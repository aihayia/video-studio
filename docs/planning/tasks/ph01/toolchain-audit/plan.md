# PH01-T01 — Audit the local render toolchain

- **Phase** [PH01 — Foundation and hybrid render PoC](../README.md)
- **Authorization** The user requested creation and execution of one task. PH01's first prerequisite was selected from the roadmap.

The [roadmap](../../../implementation-plan.md) flags missing render tools in the Windows shell. This task checks the commands and common local installation paths so the next setup step has a concrete starting point.

## 1. Goal and acceptance criteria

- Identify which prerequisite commands resolve in the workspace shell and confirm Node can run.
- Check common local paths for Python and FFmpeg when PATH does not expose working executables.
- Record which prerequisites need setup or further verification before attempting the hybrid render.

## 2. Approach and integration points

Use PowerShell command discovery and file checks. Compare the results with the local toolchain prerequisites in the roadmap.

## 3. Execution steps

1. Check command resolution for Python, uv, Manim, FFmpeg, FFprobe and Node.
2. Check common local paths for Python and FFmpeg, and run Node's version command.
3. Record the outcome in the phase index and this task plan.

## 4. Files

| Path | Change | Purpose |
|---|---|---|
| `docs/planning/tasks/ph01/README.md` | New | Index the task and show the phase flow. |
| `docs/planning/tasks/ph01/toolchain-audit/plan.md` | New | Record the task scope and evidence. |

## 5. Exceptions

A WindowsApps Python alias only establishes command resolution. Finding no executable in the sampled paths leaves other locations unverified.

## 6. Verification

```powershell
Get-Command python,py,uv,manim,ffmpeg,ffprobe,node -All -ErrorAction SilentlyContinue
Get-Item .venv/Scripts/python.exe,OpenMontage/.venv/Scripts/python.exe,hyperframes/node_modules/ffmpeg-static/ffmpeg.exe,C:/ffmpeg/bin/ffmpeg.exe,C:/ProgramData/chocolatey/bin/ffmpeg.exe -ErrorAction SilentlyContinue
Get-ChildItem -LiteralPath "$env:LOCALAPPDATA\Programs\Python" -Filter python.exe -Recurse -ErrorAction SilentlyContinue
node --version
```

## 7. Execution results

- Node ran and reported `v24.14.1`.
- Python resolved to the WindowsApps alias. The sampled local paths returned no Python or FFmpeg executable.
- `py`, `uv`, `manim`, `ffmpeg` and `ffprobe` did not resolve in this shell. The next setup step is to make a working Python and Manim environment and FFmpeg/FFprobe available, then verify them with a smoke render.
- The daily branch script returned `WORKTREE_DIRTY`. The working tree already contained an untracked roadmap at the start of the task, so the task record was left uncommitted.
