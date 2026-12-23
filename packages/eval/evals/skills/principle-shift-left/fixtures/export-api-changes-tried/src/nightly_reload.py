"""Loads the vendor's nightly dump into storage. Runs from cron at 01:00."""

import json

import storage
from config import DUMP_PATH


def read_dump(path=DUMP_PATH):
    with open(path, encoding="utf-8") as dump:
        for line in dump:
            yield json.loads(line)


def main():
    storage.replace_all(storage.connect(), read_dump())


if __name__ == "__main__":
    main()
