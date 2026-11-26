from dataclasses import dataclass
from fractions import Fraction
from pathlib import Path
from typing import Protocol


@dataclass(frozen=True)
class EngineCapabilities:
    engine_id: str
    version: str
    renderer: str
    transparent: bool
    profiles: tuple[str, ...]


@dataclass(frozen=True)
class RenderJob:
    scene_file: Path
    scene_class: str
    profile_id: str
    output_directory: Path
    transparent: bool = False


@dataclass(frozen=True)
class ValidationResult:
    diagnostics: str = ""


@dataclass(frozen=True)
class RenderArtifact:
    path: Path
    width: int
    height: int
    fps: Fraction
    duration: Fraction


@dataclass(frozen=True)
class RenderResult:
    artifact: RenderArtifact | None = None
    diagnostics: str = ""


class EngineAdapter(Protocol):
    def capabilities(self) -> EngineCapabilities: ...

    def validate(self, job: RenderJob) -> ValidationResult: ...

    def render(self, job: RenderJob) -> RenderResult: ...
