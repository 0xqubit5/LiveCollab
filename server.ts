import { createServer } from "http";
import next from "next";
import { Server } from "socket.io";
import { closeDatabase } from "./src/lib/db";

interface RoomFile {
    name: string;
    language: string;
    content: string;
}

interface RoomUser {
    id: string;
    name: string;
    color: string;
}

interface RoomData {
    files: Record<string, RoomFile>;
    users: Record<string, RoomUser>;
}

const dev = process.env.NODE_ENV !== "production";
const listenHost = process.env.HOST?.trim() || (dev ? "localhost" : undefined);
const nextHostname = listenHost ?? "0.0.0.0";
const parsePort = (raw: string | undefined): number => {
    const parsed = Number.parseInt(raw ?? "", 10);
    return Number.isInteger(parsed) && parsed > 0 && parsed <= 65_535 ? parsed : 3000;
};
const defaultPort = parsePort(process.env.PORT);

const EMPTY_ROOM_TTL_MS = 5 * 60_000;
const MAX_ROOMS = 1_000;
const MAX_FILES_PER_ROOM = 100;
const MAX_FILE_CONTENT_LENGTH = 512 * 1024;
const MAX_FILE_NAME_LENGTH = 128;
const MAX_ROOM_ID_LENGTH = 128;
const MAX_USER_NAME_LENGTH = 64;
const MAX_CHAT_MESSAGE_LENGTH = 2_000;

const normalizeOrigin = (raw: string | undefined): string | undefined => {
    const trimmed = raw?.trim();
    if (!trimmed) return undefined;
    try {
        return new URL(trimmed).origin;
    } catch {
        return undefined;
    }
};

const normalizeHostOrigin = (raw: string | undefined): string | undefined => {
    const trimmed = raw?.trim();
    if (!trimmed) return undefined;
    return normalizeOrigin(
        trimmed.startsWith("http://") || trimmed.startsWith("https://")
            ? trimmed
            : `https://${trimmed}`
    );
};

const allowedCorsOrigins = Array.from(
    new Set(
        [
            normalizeOrigin(process.env.BETTER_AUTH_URL),
            normalizeOrigin(process.env.RENDER_EXTERNAL_URL),
            normalizeHostOrigin(process.env.RAILWAY_PUBLIC_DOMAIN),
            ...(process.env.TRUSTED_ORIGINS ?? "")
                .split(",")
                .map((origin) => origin.trim())
                .filter(Boolean),
        ].filter((origin): origin is string => Boolean(origin))
    )
);

const createRoomData = (): RoomData => {
    const files: Record<string, RoomFile> = Object.create(null);
    files["main.js"] = {
        name: "main.js",
        language: "javascript",
        content: "// Start coding here...",
    };
    const users: Record<string, RoomUser> = Object.create(null);
    return { files, users };
};

const isPayloadObject = (payload: unknown): payload is Record<string, unknown> =>
    typeof payload === "object" && payload !== null;

let activeIo: Server | undefined;
let activeHttpServer: ReturnType<typeof createServer> | undefined;
let clearAllRoomTimers: (() => void) | undefined;
let isShuttingDown = false;

const shutdown = (signal: NodeJS.Signals) => {
    if (isShuttingDown) return;
    isShuttingDown = true;
    console.log(`\nReceived ${signal}. Shutting down gracefully...`);
    clearAllRoomTimers?.();

    const forceExitTimer = setTimeout(() => {
        console.error("Forced shutdown after timeout.");
        process.exit(1);
    }, 10_000);
    forceExitTimer.unref();

    const run = async () => {
        try {
            if (activeIo) {
                activeHttpServer?.closeIdleConnections?.();
                await activeIo.close();
            } else if (activeHttpServer) {
                activeHttpServer.closeIdleConnections?.();
                await new Promise<void>((resolve, reject) => {
                    activeHttpServer!.close((err) => (err ? reject(err) : resolve()));
                });
            }
            await closeDatabase();
            clearTimeout(forceExitTimer);
            process.exit(0);
        } catch (err) {
            console.error("Error during graceful shutdown:", err);
            clearTimeout(forceExitTimer);
            process.exit(1);
        }
    };

    void run();
};

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

const startServer = (port: number) => {
    // when using middleware `hostname` and `port` must be provided below
    const app = next({ dev, hostname: nextHostname, port });
    const handle = app.getRequestHandler();

    app.prepare().then(() => {
        if (isShuttingDown) return;

        // Store room state keyed by roomId and track joined rooms per socket for O(1) cleanup
        const rooms = new Map<string, RoomData>();
        const socketRooms = new Map<string, Set<string>>();
        const emptyRoomTimers = new Map<string, ReturnType<typeof setTimeout>>();

        clearAllRoomTimers = () => {
            for (const timer of emptyRoomTimers.values()) {
                clearTimeout(timer);
            }
            emptyRoomTimers.clear();
        };

        const httpServer = createServer((req, res) => {
            const rawUrl = req.url ?? "/";
            const queryIndex = rawUrl.indexOf("?");
            const urlPath = queryIndex === -1 ? rawUrl : rawUrl.slice(0, queryIndex);

            if (
                (req.method === "GET" || req.method === "HEAD") &&
                (urlPath === "/health" || urlPath === "/api/health")
            ) {
                res.statusCode = 200;
                res.setHeader("Content-Type", "application/json; charset=utf-8");
                res.setHeader("Cache-Control", "no-store");
                if (req.method === "HEAD") {
                    res.end();
                } else {
                    res.end(
                        JSON.stringify({
                            status: "ok",
                            uptime: Math.floor(process.uptime()),
                            timestamp: new Date().toISOString(),
                            rooms: rooms.size,
                        })
                    );
                }
                return;
            }

            handle(req, res);
        });

        // Exceed reverse-proxy idle timeouts (Render recommends 120s) to avoid 502 keep-alive races.
        httpServer.keepAliveTimeout = 120_000;
        httpServer.headersTimeout = 125_000;

        const io = new Server(httpServer, {
            cors: {
                origin: dev ? "*" : allowedCorsOrigins.length > 0 ? allowedCorsOrigins : false,
                methods: ["GET", "POST"],
            },
            maxHttpBufferSize: 1_000_000,
            perMessageDeflate: {
                threshold: 1024,
            },
            pingInterval: 25_000,
            pingTimeout: 20_000,
        });

        const clearEmptyRoomTimer = (roomId: string) => {
            const timer = emptyRoomTimers.get(roomId);
            if (timer) {
                clearTimeout(timer);
                emptyRoomTimers.delete(roomId);
            }
        };

        const leaveRoom = (socketId: string, roomId: string) => {
            const room = rooms.get(roomId);
            if (!room || !Object.hasOwn(room.users, socketId)) return;

            delete room.users[socketId];
            const remainingUsers = Object.values(room.users);
            if (remainingUsers.length === 0) {
                clearEmptyRoomTimer(roomId);
                const timer = setTimeout(() => {
                    emptyRoomTimers.delete(roomId);
                    const current = rooms.get(roomId);
                    if (current && Object.keys(current.users).length === 0) {
                        rooms.delete(roomId);
                    }
                }, EMPTY_ROOM_TTL_MS);
                timer.unref?.();
                emptyRoomTimers.set(roomId, timer);
            } else {
                io.to(roomId).emit("active-users", remainingUsers);
            }
        };

        io.on("connection", (socket) => {
            if (dev) {
                console.log("Client connected:", socket.id);
            }

            socket.on("join-room", (payload: unknown) => {
                if (!isPayloadObject(payload)) return;
                const { roomId, userName } = payload;

                if (typeof roomId !== "string" || !roomId || roomId.length > MAX_ROOM_ID_LENGTH) {
                    if (dev) console.log("Invalid roomId in join-room");
                    return;
                }

                let roomData = rooms.get(roomId);
                if (!roomData) {
                    if (rooms.size >= MAX_ROOMS) {
                        console.warn(`Room limit (${MAX_ROOMS}) reached; rejecting room ${roomId}`);
                        socket.emit("room-error", "Server is at room capacity. Please try again later.");
                        return;
                    }
                    roomData = createRoomData();
                    rooms.set(roomId, roomData);
                }

                const joinedRooms = socketRooms.get(socket.id) ?? new Set<string>();
                for (const prevRoomId of joinedRooms) {
                    if (prevRoomId !== roomId) {
                        socket.leave(prevRoomId);
                        leaveRoom(socket.id, prevRoomId);
                        joinedRooms.delete(prevRoomId);
                    }
                }
                clearEmptyRoomTimer(roomId);
                joinedRooms.add(roomId);
                socketRooms.set(socket.id, joinedRooms);

                socket.join(roomId);
                const normalizedName =
                    typeof userName === "string" && userName.trim()
                        ? userName.trim().slice(0, MAX_USER_NAME_LENGTH)
                        : `User ${socket.id.slice(0, 4)}`;
                const user: RoomUser = {
                    id: socket.id,
                    name: normalizedName,
                    color: `#${Math.floor(Math.random() * 0x1000000).toString(16).padStart(6, "0")}`,
                };

                if (dev) {
                    console.log(`${user.name} joined room ${roomId}`);
                }

                // Add user to room
                roomData.users[socket.id] = user;

                // Sync initial data
                socket.emit("sync-files", roomData.files);

                // Broadcast active users list
                io.to(roomId).emit("active-users", Object.values(roomData.users));
            });

            // Handle cursor movement
            socket.on("cursor-move", (payload: unknown) => {
                if (!isPayloadObject(payload)) return;
                const { roomId, position } = payload;
                if (typeof roomId !== "string" || !roomId) return;

                const room = rooms.get(roomId);
                const user = room && Object.hasOwn(room.users, socket.id) ? room.users[socket.id] : undefined;

                if (user) {
                    // Broadcast to others excluding sender
                    socket.to(roomId).emit("cursor-move", {
                        userId: socket.id,
                        userName: user.name,
                        userColor: user.color,
                        position,
                    });
                }
            });

            // Handle selection change
            socket.on("selection-change", (payload: unknown) => {
                if (!isPayloadObject(payload)) return;
                const { roomId, selection } = payload;
                if (typeof roomId !== "string" || !roomId) return;

                const room = rooms.get(roomId);
                const user = room && Object.hasOwn(room.users, socket.id) ? room.users[socket.id] : undefined;

                if (user) {
                    socket.to(roomId).emit("selection-change", {
                        userId: socket.id,
                        userName: user.name,
                        userColor: user.color,
                        selection,
                    });
                }
            });

            socket.on("chat-message", (payload: unknown) => {
                if (!isPayloadObject(payload)) return;
                const { roomId, message, userName } = payload;
                if (
                    typeof roomId !== "string" ||
                    !roomId ||
                    typeof message !== "string" ||
                    !message ||
                    message.length > MAX_CHAT_MESSAGE_LENGTH
                ) {
                    return;
                }

                const room = rooms.get(roomId);
                const user = room && Object.hasOwn(room.users, socket.id) ? room.users[socket.id] : undefined;
                if (!user) return;

                const sender =
                    typeof userName === "string" && userName.trim()
                        ? userName.trim().slice(0, MAX_USER_NAME_LENGTH)
                        : user.name;
                const timestamp = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
                io.to(roomId).emit("chat-message", {
                    sender,
                    message,
                    timestamp,
                    isSystem: false,
                });
            });

            socket.on("code-change", (payload: unknown) => {
                if (!isPayloadObject(payload)) return;
                const { roomId, fileName, code } = payload;
                if (
                    typeof roomId !== "string" ||
                    !roomId ||
                    typeof fileName !== "string" ||
                    fileName.length > MAX_FILE_NAME_LENGTH ||
                    typeof code !== "string" ||
                    code.length > MAX_FILE_CONTENT_LENGTH
                ) {
                    return;
                }

                const roomData = rooms.get(roomId);
                if (!roomData || !Object.hasOwn(roomData.users, socket.id)) return;
                if (Object.hasOwn(roomData.files, fileName)) {
                    roomData.files[fileName].content = code;
                }
                socket.to(roomId).emit("code-change", { fileName, code });
            });

            socket.on("create-file", (payload: unknown) => {
                if (!isPayloadObject(payload)) return;
                const { roomId, fileName, language } = payload;
                if (
                    typeof roomId !== "string" ||
                    !roomId ||
                    typeof fileName !== "string" ||
                    !fileName ||
                    fileName.length > MAX_FILE_NAME_LENGTH
                ) {
                    return;
                }

                const roomData = rooms.get(roomId);
                if (
                    roomData &&
                    Object.hasOwn(roomData.users, socket.id) &&
                    !Object.hasOwn(roomData.files, fileName) &&
                    Object.keys(roomData.files).length < MAX_FILES_PER_ROOM
                ) {
                    const file: RoomFile = {
                        name: fileName,
                        language: typeof language === "string" ? language.slice(0, 32) : "javascript",
                        content: "",
                    };
                    roomData.files[fileName] = file;
                    io.to(roomId).emit("file-created", file);
                }
            });

            socket.on("delete-file", (payload: unknown) => {
                if (!isPayloadObject(payload)) return;
                const { roomId, fileName } = payload;
                if (
                    typeof roomId !== "string" ||
                    !roomId ||
                    typeof fileName !== "string" ||
                    fileName.length > MAX_FILE_NAME_LENGTH
                ) {
                    return;
                }

                const roomData = rooms.get(roomId);
                if (roomData && Object.hasOwn(roomData.users, socket.id)) {
                    if (Object.hasOwn(roomData.files, fileName)) {
                        delete roomData.files[fileName];
                    }
                    io.to(roomId).emit("file-deleted", fileName);
                }
            });

            socket.on("draw-line", (payload: unknown) => {
                if (!isPayloadObject(payload)) return;
                const { roomId, prevPoint, currentPoint, color, width } = payload;
                if (typeof roomId !== "string" || !roomId) return;

                const roomData = rooms.get(roomId);
                if (!roomData || !Object.hasOwn(roomData.users, socket.id)) return;
                socket.to(roomId).emit("draw-line", { prevPoint, currentPoint, color, width });
            });

            socket.on("clear-board", (payload: unknown) => {
                if (!isPayloadObject(payload)) return;
                const { roomId } = payload;
                if (typeof roomId !== "string" || !roomId) return;

                const roomData = rooms.get(roomId);
                if (!roomData || !Object.hasOwn(roomData.users, socket.id)) return;
                io.to(roomId).emit("clear-board");
            });

            socket.on("disconnect", () => {
                const joinedRooms = socketRooms.get(socket.id);
                if (!joinedRooms) return;

                for (const roomId of joinedRooms) {
                    leaveRoom(socket.id, roomId);
                }
                socketRooms.delete(socket.id);
            });
        });

        const onListen = () => {
            activeIo = io;
            activeHttpServer = httpServer;
            const addr = httpServer.address();
            const rawHost =
                listenHost ??
                (typeof addr === "object" && addr !== null && addr.address !== "::"
                    ? addr.address
                    : nextHostname);
            const displayHost = rawHost.includes(":") ? `[${rawHost}]` : rawHost;
            console.log(`> Ready on http://${displayHost}:${port} (${dev ? "dev" : "production"})`);
        };

        httpServer.once("error", (err: NodeJS.ErrnoException) => {
            if (err.code === "EADDRINUSE" && !process.env.PORT) {
                const nextPort = port + 1;
                console.warn(`Port ${port} is busy. Retrying on http://${nextHostname}:${nextPort}...`);
                startServer(nextPort);
                return;
            }
            console.error(err);
            process.exit(1);
        });

        if (listenHost) {
            httpServer.listen(port, listenHost, onListen);
        } else {
            // Omit host in production so Node binds dual-stack (IPv4 + IPv6 on Linux)
            // for both Render's IPv4 edge and Railway's IPv4/IPv6 networking.
            httpServer.listen(port, onListen);
        }
    }).catch((err) => {
        console.error("Failed to prepare Next.js app:", err);
        process.exit(1);
    });
};

startServer(defaultPort);
