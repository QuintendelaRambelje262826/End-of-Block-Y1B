"""Is the test setup fair? A model may only learn from the past, and never sees the answers."""

import pytest

from evaluation import BACKTEST_MONTHS, backtest, compare, final_test, load_data, scores

DATA = load_data()


def test_the_backtest_only_trains_on_earlier_months():
    months = []

    # this "model" checks what it gets, and then answers with the Elo chance
    def model(train, test):
        months.append(test["datetime_utc"].min()[:7])
        assert train["datetime_utc"].max() < months[-1]
        assert "team1_win" not in test  # the model can't peek at the answer
        return test["elo_win_prob"]

    results = backtest(DATA, model)
    assert months == BACKTEST_MONTHS
    assert results["is_dlns"].all()


def test_the_final_test_only_trains_on_maps_before_september():
    def model(train, test):
        assert train["datetime_utc"].max() < "2026-09-01" <= test["datetime_utc"].min()
        return test["elo_win_prob"]

    results = final_test(DATA, model)
    assert results["is_dlns"].all()
    assert scores(results)["log_loss"] == pytest.approx(0.627, abs=0.001)  # the baseline in the README


def test_compare_sees_a_better_model_and_not_a_copy():
    elo = backtest(DATA, lambda train, test: test["elo_win_prob"])
    know_it_all = elo.assign(p=elo["team1_win"].map({1: 0.9, 0: 0.1}))
    assert compare(elo, elo) == {"difference": 0, "low": 0, "high": 0}
    assert compare(know_it_all, elo)["high"] < 0
