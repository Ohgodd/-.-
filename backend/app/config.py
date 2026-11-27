import ssl
from functools import lru_cache
from pathlib import Path

from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy import URL


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=Path(__file__).resolve().parents[1] / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    database_url: SecretStr | None = None
    mysql_host: str = "127.0.0.1"
    mysql_port: int = Field(default=3306, ge=1, le=65535)
    mysql_database: str = "imyu"
    mysql_user: str = "imyu"
    mysql_password: SecretStr = SecretStr("")
    mysql_ssl: bool = False
    cors_origins: list[str] = ["http://localhost:5173", "http://127.0.0.1:5173"]
    session_ttl_hours: int = Field(default=24, ge=1, le=720)
    jwt_secret: SecretStr = Field(min_length=32)
    jwt_issuer: str = "imyu-api"
    jwt_audience: str = "imyu-web"
    storage_project_root: Path = Path(__file__).resolve().parents[2]

    @property
    def mysql_connect_args(self) -> dict:
        args = {"connect_timeout": 5}
        if self.mysql_ssl:
            args["ssl"] = ssl.create_default_context()
        return args

    @property
    def sqlalchemy_url(self) -> URL | str:
        if self.database_url:
            return self.database_url.get_secret_value()
        return URL.create(
            "mysql+pymysql",
            username=self.mysql_user,
            password=self.mysql_password.get_secret_value(),
            host=self.mysql_host,
            port=self.mysql_port,
            database=self.mysql_database,
            query={"charset": "utf8mb4"},
        )


@lru_cache
def get_settings() -> Settings:
    return Settings()
