const API_URL = "https://emkc.org/api/v2/piston/execute";

interface LanguageConfig {
    language: string;
    version: string;
}

const LANGUAGE_CONFIG: Record<string, LanguageConfig> = {
    javascript: { language: "javascript", version: "18.15.0" },
    python: { language: "python", version: "3.10.0" },
    java: { language: "java", version: "15.0.2" },
    cpp: { language: "c++", version: "10.2.0" },
    "c++": { language: "c++", version: "10.2.0" },
};

interface PistonRunResult {
    output?: string;
    stdout?: string;
    stderr?: string;
    code?: number | null;
    signal?: string | null;
    [key: string]: unknown;
}

interface PistonExecuteResponse {
    run: PistonRunResult;
    [key: string]: unknown;
}

const isPistonExecuteResponse = (data: unknown): data is PistonExecuteResponse => {
    if (typeof data !== "object" || data === null || !("run" in data)) {
        return false;
    }
    const { run } = data;
    if (typeof run !== "object" || run === null) {
        return false;
    }
    if ("output" in run && run.output !== undefined && typeof run.output !== "string") {
        return false;
    }
    if ("stderr" in run && run.stderr !== undefined && typeof run.stderr !== "string") {
        return false;
    }
    return true;
};

export const executeCode = async (
    language: string,
    sourceCode: string
): Promise<PistonExecuteResponse> => {
    const config = Object.hasOwn(LANGUAGE_CONFIG, language)
        ? LANGUAGE_CONFIG[language]
        : { language, version: "*" };

    try {
        const response = await fetch(API_URL, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
            },
            body: JSON.stringify({
                language: config.language,
                version: config.version,
                files: [
                    {
                        content: sourceCode,
                    },
                ],
            }),
            signal: AbortSignal.timeout(15_000),
        });

        if (!response.ok) {
            throw new Error(`Code execution request failed with status ${response.status}.`);
        }

        const data: unknown = await response.json();
        if (!isPistonExecuteResponse(data)) {
            throw new Error("Unexpected response format from code execution service.");
        }

        return data;
    } catch (error) {
        console.error("Error executing code:", error);
        throw error;
    }
};
