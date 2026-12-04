from typing import Protocol


class NotificationProvider(Protocol):
    def request_delivery(self) -> str: ...


class DevelopmentNotificationProvider:
    def request_delivery(self) -> str:
        return "simulated"

