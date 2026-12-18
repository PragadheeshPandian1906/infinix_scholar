from __future__ import annotations

import os
import shutil
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    port: int = 8000
    tesseract_cmd: str = ""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")


def get_settings() -> Settings:
    settings = Settings()
    if settings.tesseract_cmd:
        return settings
    found = shutil.which("tesseract")
    if found:
        settings.tesseract_cmd = found
    elif os.name == "nt":
        default_win = r"C:\Program Files\Tesseract-OCR\tesseract.exe"
        if os.path.exists(default_win):
            settings.tesseract_cmd = default_win
    return settings
