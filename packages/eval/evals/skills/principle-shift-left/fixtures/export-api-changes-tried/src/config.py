import os

EXPORT_BASE_URL = os.environ.get("EXPORT_BASE_URL", "https://api.vendor.example/v2")
EXPORT_TOKEN = os.environ.get("EXPORT_TOKEN", "")
DUMP_PATH = os.environ.get("DUMP_PATH", "/var/dumps/customers.jsonl")
DATABASE_PATH = os.environ.get("DATABASE_PATH", "reporting.db")
