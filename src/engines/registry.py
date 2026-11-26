from importlib.metadata import PackageNotFoundError, version
from pathlib import Path
from shutil import which
import tomllib

from .contracts import EngineAdapter, EngineCapabilities
from .manim.adapter import ManimAdapter


CONFIGS = Path(__file__).resolve().parents[2] / "configs"
ADAPTERS = {"src.engines.manim.adapter:ManimAdapter": ManimAdapter}


class EngineUnavailableError(LookupError):
    pass


def resolve_engine(engine_id: str, *, ffprobe: str = "ffprobe") -> EngineAdapter:
    with (CONFIGS / "engine_registry.toml").open("rb") as file:
        engines = tomllib.load(file)
    if engine_id not in engines:
        raise LookupError(f"unknown engine: {engine_id}")
    entry = engines[engine_id]
    if entry["status"] != "implemented":
        raise EngineUnavailableError(f"engine {engine_id} is {entry['status']}")
    adapter = ADAPTERS.get(entry.get("adapter"))
    if adapter is None:
        raise EngineUnavailableError(f"adapter is unavailable for engine: {engine_id}")

    try:
        manim_version = version("manim")
    except PackageNotFoundError as error:
        raise EngineUnavailableError("Manim is unavailable in the current Python environment") from error
    probe = which(ffprobe)
    if probe is None:
        raise EngineUnavailableError(f"FFprobe is unavailable: {ffprobe}")
    with (CONFIGS / "render_profiles" / "defaults.toml").open("rb") as file:
        profiles = tomllib.load(file)
    capabilities = EngineCapabilities(
        engine_id, manim_version, entry["renderer"], entry["transparent"], tuple(profiles)
    )
    return adapter(capabilities, profiles, probe)
