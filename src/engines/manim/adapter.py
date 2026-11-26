from fractions import Fraction
import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory

from ..contracts import EngineCapabilities, RenderArtifact, RenderJob, RenderResult, ValidationResult


class ManimAdapter:
    def __init__(self, capabilities: EngineCapabilities, profiles: dict[str, dict[str, int]], ffprobe: str):
        self._capabilities = capabilities
        self._profiles = profiles
        self._ffprobe = ffprobe

    def capabilities(self) -> EngineCapabilities:
        return self._capabilities

    def validate(self, job: RenderJob) -> ValidationResult:
        if job.profile_id not in self._profiles:
            return ValidationResult(f"unknown render profile: {job.profile_id}")
        if not job.scene_file.is_file() or job.scene_file.suffix != ".py":
            return ValidationResult(f"Manim scene file must be an existing .py file: {job.scene_file}")
        if not job.scene_class.isidentifier():
            return ValidationResult(f"invalid Manim scene class: {job.scene_class}")
        return ValidationResult()

    def render(self, job: RenderJob) -> RenderResult:
        validation = self.validate(job)
        if validation.diagnostics:
            return RenderResult(diagnostics=validation.diagnostics)

        profile = self._profiles[job.profile_id]
        output = job.output_directory.resolve()
        extension = "mov" if job.transparent else "mp4"
        filename = f"{job.scene_class}.{extension}"

        try:
            output.mkdir(parents=True, exist_ok=True)
            with TemporaryDirectory(prefix="manim-", dir=output) as temporary:
                staging = Path(temporary)
                command = [
                    sys.executable, "-m", "manim", "render",
                    "--renderer", self._capabilities.renderer,
                    "--resolution", f"{profile['width']},{profile['height']}",
                    "--fps", str(profile["fps"]),
                    "--media_dir", str(staging),
                    "--disable_caching", "--output_file", filename,
                ]
                if job.transparent:
                    command.append("--transparent")
                command.extend([str(job.scene_file.resolve()), job.scene_class])
                subprocess.run(command, check=True, capture_output=True, text=True, errors="replace")
                artifact_path = next(staging.glob(f"videos/*/*/{filename}"), None)
                if artifact_path is None:
                    return RenderResult(diagnostics=f"Manim did not produce {filename}")

                probe = subprocess.run(
                    [self._ffprobe, "-v", "error", "-select_streams", "v:0",
                     "-show_entries", "stream=width,height,avg_frame_rate,duration", "-of", "json",
                     str(artifact_path)],
                    check=True, capture_output=True, text=True, errors="replace",
                )
                stream = json.loads(probe.stdout)["streams"][0]
                destination = output / filename
                artifact = RenderArtifact(
                    destination, stream["width"], stream["height"],
                    Fraction(stream["avg_frame_rate"]), Fraction(stream["duration"]),
                )
                if (artifact.width, artifact.height, artifact.fps) != (
                    profile["width"], profile["height"], profile["fps"]
                ) or artifact.duration <= 0:
                    return RenderResult(diagnostics="rendered video does not match the requested profile")
                artifact_path.replace(destination)
                return RenderResult(artifact=artifact)
        except subprocess.CalledProcessError as error:
            diagnostics = "\n".join(part.strip() for part in (error.stderr, error.stdout) if part and part.strip())
            return RenderResult(diagnostics=diagnostics or str(error))
        except (OSError, ValueError, KeyError, IndexError, ZeroDivisionError) as error:
            return RenderResult(diagnostics=f"could not produce Manim artifact: {error}")
