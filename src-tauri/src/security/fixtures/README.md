# Encryption compatibility fixture

`legacy-encrypted-data.json` contains an independently generated synthetic RSA key and AES-GCM record solely for regression tests. It has never protected application or user data. The public fixture key is intentionally checked in to verify decryption of the persisted format, including after crypto dependency upgrades; never use it outside tests.
