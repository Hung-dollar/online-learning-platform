"""LiveKit room operations, JWT grants and webhook verification."""

import asyncio
import os
from datetime import timedelta, timezone
from urllib.parse import urlsplit

from aiohttp import ClientTimeout
from flask import abort, jsonify
from livekit import api

TOKEN_TTL = timedelta(minutes=15)


def room_unavailable(message):
    response = jsonify(error={"code": "FORBIDDEN", "message": message, "details": {}})
    response.status_code = 403
    abort(response)


def credentials():
    key = os.getenv("LIVEKIT_API_KEY")
    secret = os.getenv("LIVEKIT_API_SECRET")
    if not key or not secret or key == "your_livekit_api_key" or secret == "your_livekit_api_secret":
        abort(503, description="Chưa cấu hình LiveKit.")
    return key, secret


async def _get_room(url, key, secret, name, create):
    client = api.LiveKitAPI(url, key, secret, timeout=ClientTimeout(total=10))
    try:
        if create:
            return await client.room.create_room(api.CreateRoomRequest(name=name))
        result = await client.room.list_rooms(api.ListRoomsRequest(names=[name]))
        return next((room for room in result.rooms if room.name == name), None)
    finally:
        await client.aclose()


def issue_token(user, room_name, active_session):
    is_moderator = user.role in ("teacher", "admin")
    if not is_moderator and active_session is None:
        room_unavailable("Giáo viên chưa mở phòng học.")

    key, secret = credentials()
    url = os.getenv("LIVEKIT_URL", "")
    try:
        parts = urlsplit(url)
        if (parts.scheme != "wss" or not parts.hostname or parts.username is not None
                or parts.query or parts.fragment or parts.hostname == "your-project.livekit.cloud"):
            raise ValueError
    except ValueError:
        abort(503, description="Địa chỉ LiveKit không hợp lệ.")

    sources = ["camera", "microphone"]
    if is_moderator:
        sources.extend(["screen_share", "screen_share_audio"])
    identity = f"user_{user.id}"
    grants = api.VideoGrants(
        room_join=True, room=room_name, room_admin=is_moderator,
        can_publish=True, can_subscribe=True, can_publish_data=is_moderator,
        can_publish_sources=sources,
    )
    try:
        room = asyncio.run(_get_room(url, key, secret, room_name, is_moderator and not active_session))
    except Exception:
        abort(503, description="Không thể kết nối phòng học LiveKit.")
    if not room or not room.creation_time:
        room_unavailable("Phòng học hiện không hoạt động.")
    if active_session:
        started = active_session.started_at
        if started.tzinfo is None:
            started = started.replace(tzinfo=timezone.utc)
        if int(started.timestamp()) != room.creation_time:
            abort(409, description="Phiên trước chưa kết thúc.")
    try:
        token = (
            api.AccessToken(key, secret)
            .with_identity(identity)
            .with_name(user.full_name)
            .with_ttl(TOKEN_TTL)
            .with_grants(grants)
            .to_jwt()
        )
    except Exception:
        abort(503, description="Không thể cấp token LiveKit.")
    return {
        "token": token,
        "server_url": url,
        "room_name": room_name,
        "participant": {"identity": identity, "name": user.full_name, "role": user.role},
    }, room.creation_time


def verify_event(body, signature):
    verifier = api.TokenVerifier(*credentials())
    try:
        return api.WebhookReceiver(verifier).receive(body.decode("utf-8"), signature)
    except Exception:
        abort(401)
