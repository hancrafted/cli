"""Where alerts go: the team's log, which the on-call person watches."""

import logging

log = logging.getLogger("reporting.alerts")


def raise_alert(message):
    log.error(message)
