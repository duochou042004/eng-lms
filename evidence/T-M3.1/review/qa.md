# T-M3.1-G3-qa (LC copy of the reviewer report)

QA-VERDICT T-M3.1: PASS WITH MINOR (qa-evaluator, API-level black box at 153e372; 141,748 tokens, 12.5 min; throwaway postgres:18, dev DB untouched)
AC1-AC8 PASS (all 40 cells of the §4 table by hand, 7-day window via DB time shift, isolation scan of 26 student responses, prod guard incl. JDBC loggers); AC9 left to gate/CI.
QA-1 S4 the ±10-year range bound missing from api-catalog and validation-rules -> LC fixed (+ design §3).
QA-2 S4 deployment.md LOGGING_LEVEL_* row lists only root/web/com.englms -> LC fixed (JDBC loggers).
Notes (no finding): PATCH can move an archived student's lesson (spec-consistent); unknown PATCH fields ignored; reschedule null copies the original (D6); fractional seconds kept; non-UUID IDs 400 (as existing); env-var logger names lowercased (LOGGING_LEVEL_ORG_HIBERNATE_SQL targets org.hibernate.sql, not org.hibernate.SQL); pre-existing outside the packet: DELETE /tutor/guardians/{gid}?version=abc gave 204 (backlog OQ candidate).
