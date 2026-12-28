ALTER TABLE lessons ADD COLUMN review_b uuid REFERENCES team_reviews ON DELETE CASCADE;
CREATE VIEW lesson_audience AS
 SELECT l.id AS lesson_id,a.account_id FROM lessons l JOIN available_team_reviews a ON a.id=l.team_review_id
 WHERE l.review_b IS NULL OR EXISTS(SELECT 1 FROM available_team_reviews b WHERE b.id=l.review_b AND b.account_id=a.account_id);
