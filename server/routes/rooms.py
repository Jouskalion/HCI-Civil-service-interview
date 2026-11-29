from datetime import datetime

from flask import g, jsonify

from db import get_db, now
from server.room_detail import room_detail
from server.room_service import event, room
from server.security import auth, body
from server.validation import RuleError, integer, require, text

def register(app):
    @app.get("/api/rooms")
    @auth()
    def rooms():
        sql = "SELECT r.*,u.name chief,(SELECT count(*) FROM members m JOIN users cu ON cu.id=m.user_id WHERE m.room_id=r.id AND cu.role='candidate') candidate_count FROM rooms r JOIN users u ON u.id=r.chief_id"
        args = []
        if g.user["role"] != "admin":
            sql += " WHERE EXISTS(SELECT 1 FROM members m WHERE m.room_id=r.id AND m.user_id=?)"
            args = [g.user["id"]]
        return jsonify(
            items=[dict(x) for x in get_db().execute(sql + " ORDER BY r.id DESC", args)]
        )


    @app.post("/api/rooms")
    @auth("admin")
    def create_room():
        d = body()
        title = text(d.get("title", ""), 80)
        kind = d.get("kind")
        duration = integer(d.get("duration"), 60, 7200)
        require(title and kind in ("structured", "group"), "请填写房间名称和面试形式")
        candidates = d.get("candidates")
        examiners = d.get("examiners")
        cid = d.get("chief_id")
        require(
            isinstance(candidates, list)
            and isinstance(examiners, list)
            and all(type(x) is int for x in candidates + examiners),
            "请选择参与者",
        )
        require(
            len(set(candidates)) == (1 if kind == "structured" else len(candidates))
            and (
                len(candidates) == 1
                if kind == "structured"
                else 2 <= len(candidates) <= 6
            ),
            "结构化面试须 1 位考生，小组面试须 2 至 6 位考生",
        )
        require(
            1 <= len(set(examiners)) <= 3 and cid in examiners,
            "请选择 1 至 3 位考官并指定主考官",
        )
        for ids, role in [(candidates, "candidate"), (examiners, "examiner")]:
            for uid in ids:
                require(
                    get_db()
                    .execute("SELECT 1 FROM users WHERE id=? AND role=?", (uid, role))
                    .fetchone(),
                    "参与者角色不正确",
                )
        questions = d.get("questions")
        require(
            isinstance(questions, list) and 1 <= len(questions) <= 8,
            "请提供 1 至 8 道题目",
        )
        require(kind != "group" or len(questions) == 1, "小组面试的三个阶段共用一道讨论题，请填写一道")
        qs = []
        for q in questions:
            require(isinstance(q, dict), "题目格式无效")
            b = text(q.get("body", ""), 3000)
            require(b, "题干不能为空")
            qs.append(
                (text(q.get("title", "面试题"), 80), b, text(q.get("hint", ""), 1000))
            )
        scheduled = text(d.get("scheduled", now()), 50)
        try:
            parsed = datetime.fromisoformat(scheduled)
        except ValueError:
            raise RuleError("计划时间格式无效")
        if parsed.tzinfo is None:
            parsed = parsed.astimezone()
        with get_db() as c:
            rid = c.execute(
                "INSERT INTO rooms(title,kind,chief_id,scheduled,duration,remaining,allow_text,created) VALUES (?,?,?,?,?,?,?,?)",
                (
                    title,
                    kind,
                    cid,
                    parsed.isoformat(),
                    duration,
                    duration,
                    int(d.get("allow_text") is True),
                    now(),
                ),
            ).lastrowid
            c.executemany(
                "INSERT INTO members(room_id,user_id) VALUES (?,?)",
                [(rid, x) for x in set(candidates + examiners)],
            )
            c.executemany(
                "INSERT INTO questions(room_id,position,title,body,hint) VALUES (?,?,?,?,?)",
                [(rid, i, *q) for i, q in enumerate(qs)],
            )
            event(rid, "管理员创建房间并分配考官与考生。")
        return jsonify(id=rid), 201


    @app.get("/api/rooms/<int:rid>")
    @auth()
    def detail(rid):
        return jsonify(room_detail(get_db(), room(rid), g.user))
