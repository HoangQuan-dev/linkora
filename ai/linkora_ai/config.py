from pydantic import SecretStr, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str
    # Next.js sends this token; the service answers nobody else
    ai_service_token: SecretStr
    gemini_api_key: SecretStr | None = None
    chat_model: str = "gemini-3.5-flash-lite"
    embedding_model: str = "gemini-embedding-2"
    # Runs without a key, for tests and for looking at the interface
    ai_fake_models: bool = False
    answer_timeout_seconds: float = 20

    @model_validator(mode="after")
    def check(self):
        if len(self.ai_service_token.get_secret_value()) < 20:
            raise ValueError("AI_SERVICE_TOKEN must have at least 20 characters")
        if not self.ai_fake_models and not (self.gemini_api_key and self.gemini_api_key.get_secret_value()):
            raise ValueError("Set GEMINI_API_KEY in ai/.env, or AI_FAKE_MODELS=true to run without AI")
        return self
