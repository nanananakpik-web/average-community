-- 글 목록을 마지막 댓글 시각 순서로 보여주기 위한 칸. 지우거나 가린 댓글은 치지 않음
ALTER TABLE q ADD COLUMN last INTEGER NOT NULL DEFAULT 0;
UPDATE q SET last=MAX(at, COALESCE((SELECT MAX(at) FROM c WHERE qid=q.id AND hidden=0 AND gone=0), 0));
CREATE INDEX q_last ON q(last DESC, id DESC) WHERE hidden=0;
CREATE TRIGGER q_last_new AFTER INSERT ON q BEGIN
  UPDATE q SET last=NEW.at WHERE id=NEW.id;
END;
CREATE TRIGGER c_last_add AFTER INSERT ON c BEGIN
  UPDATE q SET last=MAX(last, NEW.at) WHERE id=NEW.qid;
END;
CREATE TRIGGER c_last_del AFTER DELETE ON c BEGIN
  UPDATE q SET last=MAX(at, COALESCE((SELECT MAX(at) FROM c WHERE qid=OLD.qid AND hidden=0 AND gone=0), 0)) WHERE id=OLD.qid;
END;
CREATE TRIGGER c_last_change AFTER UPDATE OF hidden, gone ON c BEGIN
  UPDATE q SET last=MAX(at, COALESCE((SELECT MAX(at) FROM c WHERE qid=NEW.qid AND hidden=0 AND gone=0), 0)) WHERE id=NEW.qid;
END;
