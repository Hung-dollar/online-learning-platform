from datetime import timezone

from flask import abort, request


def read_post(*fields):
    body = request.get_json(silent=True)
    if not isinstance(body, dict):
        abort(400, description="Cần gửi một đối tượng JSON.")
    if body.keys() != set(fields):
        abort(400, description="Các trường JSON không đúng yêu cầu.")
    result = {}
    for key in fields:
        value = body.get(key)
        if not isinstance(value, str) or not value.strip() or "\x00" in value:
            abort(422, description=f"{key} phải là chuỗi không rỗng.")
        try:
            value.encode("utf-8")
        except UnicodeEncodeError:
            abort(422, description=f"{key} không hợp lệ.")
        result[key] = value.strip()
    if len(result.get("title", "")) > 255:
        abort(422, description="Tiêu đề tối đa 255 ký tự.")
    return result


def serialize_post(post):
    author = post.author
    created = post.created_at
    if created.tzinfo is None:
        created = created.replace(tzinfo=timezone.utc)
    return {
        "id": post.id,
        "content": post.content,
        "author": {"id": author.id, "full_name": author.full_name, "role": author.role},
        "created_at": created.astimezone(timezone.utc).isoformat().replace("+00:00", "Z"),
    }


def serialize_topic(topic, reply_count):
    return {
        **serialize_post(topic),
        "title": topic.title,
        "reply_count": reply_count,
        "is_pinned": bool(getattr(topic, "is_pinned", False)),
    }
