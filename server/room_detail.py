"""Build the room snapshot visible to one participant."""

import json
import time

from server.room_service import can_connect_media, remaining, results


def visible_questions(questions, room, role):
    if role != "candidate":
        return questions
    if room["status"] == "waiting":
        return [
            {"id": q["id"], "position": q["position"], "title": "面试开始后展示",
             "body": "请先检查设备并准备候考。", "hint": ""}
            for q in questions
        ]
    if room["kind"] == "structured":
        return [q for q in questions if q["position"] <= room["current_question"]]
    return questions


def room_members(db, rid, now):
    members = [dict(row) for row in db.execute("""
        SELECT u.id, u.name, u.role, m.ready, m.raised, m.device_json,
               EXISTS(SELECT 1 FROM presence p WHERE p.room_id=m.room_id
                      AND p.user_id=u.id AND p.seen>?) AS online
        FROM members m JOIN users u ON u.id=m.user_id
        WHERE m.room_id=? ORDER BY u.id
    """, (now - 20, rid))]
    for member in members:
        member["device"] = json.loads(member.pop("device_json"))
        member["online"] = bool(member["online"])
    return members


def submission_progress(db, rid, members):
    counts = dict(db.execute("""
        SELECT candidate_id, count(*) FROM scores
        WHERE room_id=? AND submitted=1 GROUP BY candidate_id
    """, (rid,)))
    expected = sum(m["role"] == "examiner" for m in members)
    return [
        {"candidate_id": m["id"], "submitted": counts.get(m["id"], 0), "expected": expected}
        for m in members if m["role"] == "candidate"
    ]


def room_detail(db, room, viewer):
    rid, uid, role = room["id"], viewer["id"], viewer["role"]
    now = time.time()
    members = room_members(db, rid, now)
    questions = [dict(row) for row in db.execute(
        "SELECT * FROM questions WHERE room_id=? ORDER BY position", (rid,)
    )]
    member = next((m for m in members if m["id"] == uid), None)
    note = db.execute("SELECT content FROM notes WHERE room_id=? AND user_id=?", (rid, uid)).fetchone()
    own_only = " AND user_id=?" if role == "candidate" else ""
    args = (rid, uid) if role == "candidate" else (rid,)
    messages = db.execute(
        "SELECT m.*,u.name FROM messages m LEFT JOIN users u ON u.id=m.user_id WHERE room_id=?"
        + ("" if role == "examiner" else " AND kind!='examiner'")
        + " ORDER BY m.id DESC LIMIT 100", (rid,)
    )
    support = db.execute("""
        SELECT m.*,s.name sender_name,t.name recipient_name FROM support_messages m
        JOIN users s ON s.id=m.sender_id JOIN users t ON t.id=m.recipient_id
        WHERE m.room_id=? AND (m.sender_id=? OR m.recipient_id=?) ORDER BY m.id DESC LIMIT 100
    """, (rid, uid, uid)) if role != "admin" else []
    return {
        "room": {**room, "server_time": now, "seconds_left": remaining(room)},
        "members": members, "can_connect": can_connect_media(room, member, now),
        "question_count": len(questions), "questions": visible_questions(questions, room, role),
        "messages": [dict(row) for row in messages][::-1],
        "support": [dict(row) for row in support][::-1], "note": note[0] if note else "",
        "answers": [dict(row) for row in db.execute(
            "SELECT a.*,u.name FROM answers a JOIN users u ON u.id=a.user_id WHERE room_id=?"
            + own_only, args)],
        "extensions": [dict(row) for row in db.execute(
            "SELECT e.*,u.name FROM extensions e JOIN users u ON u.id=e.user_id WHERE room_id=?"
            + own_only, args)],
        "scores": [dict(row) for row in db.execute(
            "SELECT * FROM scores WHERE room_id=? AND examiner_id=?", (rid, uid)
        )] if role == "examiner" else [],
        "submission_progress": submission_progress(db, rid, members) if uid == room["chief_id"] else [],
        "results": results(rid, viewer) if room["published"] else [],
    }
