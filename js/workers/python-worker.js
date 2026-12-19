/* eslint-disable no-restricted-globals */
/**
 * SKiL MATRiX Coding Arena — Sandboxed Python Web Worker (Pyodide WebAssembly)
 * Runs user Python code 100% in-browser with 0% server load and TLE isolation.
 */
let pyodideReadyPromise = null;

async function ensurePyodide() {
    if (!pyodideReadyPromise) {
        pyodideReadyPromise = (async () => {
            importScripts('https://cdn.jsdelivr.net/pyodide/v0.26.4/full/pyodide.js');
            const pyodide = await loadPyodide({
                indexURL: 'https://cdn.jsdelivr.net/pyodide/v0.26.4/full/'
            });
            return pyodide;
        })();
    }
    return pyodideReadyPromise;
}

self.onmessage = async (event) => {
    const { id, code, stdin } = event.data || {};
    try {
        const pyodide = await ensurePyodide();
        self.postMessage({ id, type: 'started' });
        const t0 = performance.now();

        pyodide.globals.set('__sm_user_code', String(code || ''));
        pyodide.globals.set('__sm_user_stdin', String(stdin || ''));

        const resultJson = await pyodide.runPythonAsync(`
import sys, io, json, traceback

__sm_old_stdin = sys.stdin
__sm_old_stdout = sys.stdout
__sm_old_stderr = sys.stderr

__sm_out_buf = io.StringIO()
__sm_err_buf = io.StringIO()
sys.stdin = io.StringIO(__sm_user_stdin)
sys.stdout = __sm_out_buf
sys.stderr = __sm_err_buf

__sm_status = "0"
__sm_ns = {"__name__": "__main__"}
try:
    exec(compile(__sm_user_code, "solution.py", "exec"), __sm_ns)
except Exception:
    __sm_status = "1"
    traceback.print_exc(file=__sm_err_buf)
finally:
    sys.stdin = __sm_old_stdin
    sys.stdout = __sm_old_stdout
    sys.stderr = __sm_old_stderr

json.dumps({
    "status": __sm_status,
    "stdout": __sm_out_buf.getvalue(),
    "stderr": __sm_err_buf.getvalue()
})
`);
        const runtimeMs = Math.max(1, Math.round(performance.now() - t0));
        const parsed = JSON.parse(resultJson);
        self.postMessage({
            id,
            status: parsed.status,
            program_output: parsed.stdout || '',
            program_error: parsed.stderr || '',
            compiler_error: '',
            runtime_ms: runtimeMs,
            engine: 'pyodide-wasm'
        });
    } catch (err) {
        self.postMessage({
            id,
            status: '1',
            program_output: '',
            program_error: err?.message || 'Python WebAssembly execution failed.',
            compiler_error: '',
            runtime_ms: 0,
            engine: 'pyodide-wasm'
        });
    }
};
