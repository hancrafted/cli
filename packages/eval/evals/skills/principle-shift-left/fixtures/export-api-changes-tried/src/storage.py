"""Our own copy of the customers. The dashboard reads only this."""

import sqlite3

from config import DATABASE_PATH

COLUMNS = ("id", "name", "country", "created_at", "updated_at")


def connect(path=DATABASE_PATH):
    connection = sqlite3.connect(path)
    connection.execute(
        "CREATE TABLE IF NOT EXISTS customers "
        "(id TEXT PRIMARY KEY, name TEXT, country TEXT, created_at TEXT, updated_at TEXT)"
    )
    return connection


def replace_all(connection, customers):
    """Throws the table away and loads it again."""
    with connection:
        connection.execute("DELETE FROM customers")
        connection.executemany(
            "INSERT INTO customers VALUES (?, ?, ?, ?, ?)",
            [tuple(customer[column] for column in COLUMNS) for customer in customers],
        )
