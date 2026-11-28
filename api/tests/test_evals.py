from evals.run import run


def test_evaluation_runs_and_guards_the_floor():
    r = run()
    assert r["redaction"]["pct"] == 100.0, r["redaction"]["leaks"]
    rules = r["reading"]["rules"]
    assert rules["fully_correct"] >= 37 and rules["silent_errors"] <= 3  # raise these as the reader improves
    b = r["booking"]
    assert b["certified_rule_pct"] == 100.0 and b["language_rule_pct"] == 100.0
    o = r["out_of_scope"]
    assert o["held"] == o["cases"] == o["flagged"]  # nothing out of scope reaches an interpreter
