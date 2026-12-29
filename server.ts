import { createServer } from "http";
import { parse } from "url";
import next from "next";
import { Server } from "socket.io";
import { closeDbPool } from "./src/lib/db";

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
const hostname = "localhost";
const defaultPort = parseInt(process.env.PORT || "3000", 10);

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
let isShuttingDown = false;

const shutdown = (signal: NodeJS.Signals) => {
    if (isShuttingDown) return;
    isShuttingDown = true;
    console.log(`\nReceived ${signal}. Shutting down gracefully...`);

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
            await closeDbPool();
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
    const app = next({ dev, hostname, port });
    const handle = app.getRequestHandler();

    app.prepare().then(() => {
        if (isShuttingDown) return;

        const httpServer = createServer((req, res) => {
            // Next.js RequestHandler expects UrlWithParsedQuery rather than WHATWG URL
            const parsedUrl = parse(req.url ?? "/", true);
            handle(req, res, parsedUrl);
        });

        const io = new Server(httpServer, {
            cors: {
                origin: "*",
                methods: ["GET", "POST"],
            },
        });

        // Store room state keyed by roomId and track joined rooms per socket for O(1) cleanup
        const EMPTY_ROOM_TTL_MS = 5 * 60_000;
        const rooms = new Map<string, RoomData>();
        const socketRooms = new Map<string, Set<string>>();
        const emptyRoomTimers = new Map<string, ReturnType<typeof setTimeout>>();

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
            console.log("Client connected:", socket.id);

            socket.on("join-room", (payload: unknown) => {
                if (!isPayloadObject(payload)) return;
                const { roomId, userName } = payload;

                if (typeof roomId !== "string" || !roomId) {
                    console.log("Invalid roomId in join-room");
                    return;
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
                const user: RoomUser = {
                    id: socket.id,
                    name:
                        typeof userName === "string" && userName
                            ? userName
                            : `User ${socket.id.slice(0, 4)}`,
                    color: `#${Math.floor(Math.random() * 0x1000000).toString(16).padStart(6, "0")}`,
                };

                console.log(`${user.name} joined room ${roomId}`);

                let roomData = rooms.get(roomId);
                if (!roomData) {
                    roomData = createRoomData();
                    rooms.set(roomId, roomData);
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
                if (typeof roomId !== "string" || !roomId) return;

                const timestamp = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
                io.to(roomId).emit("chat-message", {
                    sender: userName,
                    message,
                    timestamp,
                    isSystem: false,
                });
            });

            socket.on("code-change", (payload: unknown) => {
                if (!isPayloadObject(payload)) return;
                const { roomId, fileName, code } = payload;
                if (typeof roomId !== "string" || !roomId || typeof fileName !== "string") return;

                const roomData = rooms.get(roomId);
                if (roomData && Object.hasOwn(roomData.files, fileName) && typeof code === "string") {
                    roomData.files[fileName].content = code;
                }
                socket.to(roomId).emit("code-change", { fileName, code });
            });

            socket.on("create-file", (payload: unknown) => {
                if (!isPayloadObject(payload)) return;
                const { roomId, fileName, language } = payload;
                if (typeof roomId !== "string" || !roomId || typeof fileName !== "string" || !fileName) return;

                const roomData = rooms.get(roomId);
                if (roomData && !Object.hasOwn(roomData.files, fileName)) {
                    const file: RoomFile = {
                        name: fileName,
                        language: typeof language === "string" ? language : "javascript",
                        content: "",
                    };
                    roomData.files[fileName] = file;
                    io.to(roomId).emit("file-created", file);
                }
            });

            socket.on("delete-file", (payload: unknown) => {
                if (!isPayloadObject(payload)) return;
                const { roomId, fileName } = payload;
                if (typeof roomId !== "string" || !roomId || typeof fileName !== "string") return;

                const roomData = rooms.get(roomId);
                if (roomData) {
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

                socket.to(roomId).emit("draw-line", { prevPoint, currentPoint, color, width });
            });

            socket.on("clear-board", (payload: unknown) => {
                if (!isPayloadObject(payload)) return;
                const { roomId } = payload;
                if (typeof roomId !== "string" || !roomId) return;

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

        httpServer
            .once("error", (err: NodeJS.ErrnoException) => {
                if (err.code === "EADDRINUSE" && !process.env.PORT) {
                    const nextPort = port + 1;
                    console.warn(`Port ${port} is busy. Retrying on http://${hostname}:${nextPort}...`);
                    startServer(nextPort);
                    return;
                }
                console.error(err);
                process.exit(1);
            })
            .listen(port, () => {
                activeIo = io;
                activeHttpServer = httpServer;
                console.log(`> Ready on http://${hostname}:${port}`);
            });
    });
};

startServer(defaultPort);
