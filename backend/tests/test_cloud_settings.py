import ssl

from app.config import Settings


def test_cloud_tls_verifies_server_and_certificate(monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    settings = Settings(
        _env_file=None, jwt_secret="test-only-jwt-secret-over-32-characters", mysql_ssl=True
    )
    context = settings.mysql_connect_args["ssl"]
    assert context.verify_mode == ssl.CERT_REQUIRED
    assert context.check_hostname
    assert context.cert_store_stats()["x509_ca"] > 0
    local = Settings(
        _env_file=None, jwt_secret="test-only-jwt-secret-over-32-characters", mysql_ssl=False
    )
    assert "ssl" not in local.mysql_connect_args
