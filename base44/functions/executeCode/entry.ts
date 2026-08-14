import { createClientFromRequest } from 'npm:@base44/sdk@0.8.20';

// Judge0 CE (free public instance) language IDs
const JUDGE0_LANG_MAP = {
  python:     71,
  typescript: 74,
  java:       62,
  cpp:        54,
  c:          50,
  go:         60,
  rust:       73,
  ruby:       72,
  bash:       46,
  r:          80,
  kotlin:     78,
  swift:      83,
  php:        68,
  csharp:     51,
  scala:      81,
};

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { code, language } = await req.json();
    if (!code) return Response.json({ error: 'code required' }, { status: 400 });

    const lang = (language || "python").toLowerCase();

    if (lang === "html") {
      return Response.json({ output: null, html: code });
    }

    if (lang === "javascript") {
      return Response.json({ output: null, error: "JavaScript runs in the browser — use the Run button directly." });
    }

    const langId = JUDGE0_LANG_MAP[lang];
    if (!langId) {
      return Response.json({
        output: null,
        error: `Execution for "${language}" is not supported.\nSupported: Python, TypeScript, Java, C, C++, Go, Rust, Ruby, PHP, Bash, R, Kotlin, Swift, Scala, C#.`
      });
    }

    const submitRes = await fetch("https://ce.judge0.com/submissions?base64_encoded=false&wait=true", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ language_id: langId, source_code: code, stdin: "" }),
    });

    if (!submitRes.ok) {
      const txt = await submitRes.text();
      return Response.json({ output: null, error: `Execution service unavailable: ${txt.slice(0, 200)}` });
    }

    const data = await submitRes.json();
    const statusId = data.status?.id;

    if (statusId === 6) {
      return Response.json({ output: null, error: `Compilation Error:\n${data.compile_output || "Unknown error"}` });
    }
    if (statusId === 5) {
      return Response.json({ output: null, error: "Time Limit Exceeded" });
    }
    if (statusId >= 7) {
      const errOut = data.stderr || data.message || "Runtime error";
      return Response.json({ output: data.stdout?.trim() || null, error: `Runtime Error:\n${errOut}` });
    }

    const stdout = (data.stdout || "").trim();
    const stderr = (data.stderr || "").trim();

    return Response.json({
      output: stdout || (stderr ? null : "(no output)"),
      error: stderr || null,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});