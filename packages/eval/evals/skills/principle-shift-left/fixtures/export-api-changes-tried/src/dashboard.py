"""Figures the dashboard shows."""


def customer_count(connection):
    return connection.execute("SELECT COUNT(*) FROM customers").fetchone()[0]


def figures(connection):
    return {"customers": customer_count(connection)}
