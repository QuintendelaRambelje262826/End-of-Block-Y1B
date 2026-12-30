"""Do the settings and the weights of iteration 8 only come from earlier maps?"""

import numpy as np
import pandas as pd
import pytest

from models import tuning
from tune_models import like_our_site

FOLDS = np.repeat(["2026-01", "2026-02", "2026-03"], 40)


def made_up_models() -> tuple[pd.DataFrame, np.ndarray]:
    """`good` is right in 8 of 10 maps in the first fold and wrong after that. `bad` is the other way around."""
    won = np.tile([1, 0], 60)
    direction = np.where(won == 1, 1.0, -1.0)
    right = np.arange(120) % 10 < 8
    good = np.where((FOLDS == "2026-01") == right, direction, -direction)
    return pd.DataFrame({"good": good, "bad": -good}), won


def test_the_settings_come_from_the_folds_before():
    models, won = made_up_models()
    chosen = tuning.choose(models, won, FOLDS, ["2026-02", "2026-03"])
    assert np.isnan(chosen[:40]).all()
    np.testing.assert_array_equal(chosen[40:80], models["good"][40:80])  # it can't know yet that `good` stops working
    np.testing.assert_array_equal(chosen[80:], models["bad"][80:])  # `bad` now has the best score of the first two


def test_a_later_result_changes_no_earlier_choice_or_weight():
    models, won = made_up_models()
    other = np.where(FOLDS == "2026-02", 1 - won, won)
    for answer in (tuning.choose, tuning.stack):
        before, after = (answer(models, results, FOLDS, ["2026-02", "2026-03"]) for results in (won, other))
        np.testing.assert_array_equal(before[40:80], after[40:80])
        assert not np.allclose(before[80:], after[80:])


def test_a_model_that_is_too_sure_gets_a_small_weight():
    """`good` is right in 80% of the first maps. When it says 99.3% (log-odds 5), the best weight is log(0.8 / 0.2) / 5."""
    models, won = made_up_models()
    first = FOLDS == "2026-01"
    weights = tuning.learn_weights(np.tile(5 * models[["good"]][first].to_numpy(), (100, 1)), np.tile(won[first], 100))
    assert weights == pytest.approx([np.log(4) / 5], abs=0.01)


def test_weights_are_never_negative():
    models, won = made_up_models()
    first = FOLDS == "2026-01"
    assert (tuning.learn_weights(models[first].to_numpy(), won[first]) >= 0).all()


def test_all_maps_of_the_final_test_are_one_fold():
    maps = pd.DataFrame({"datetime_utc": ["2026-08-31T23:59", "2026-09-01T00:00", "2026-12-18T20:00"]})
    assert list(tuning.folds(maps)) == ["2026-08", "2026-09", "2026-09"]


def test_a_map_is_like_our_site_after_three_maps_of_both_teams():
    """Maps of the last 24 hours don't count, and a team name without enough maps is left out."""
    rows = [("a", f"2026-01-0{day}T20:00", "Red", "Blue") for day in (1, 2, 3)]
    rows += [("too early", "2026-01-04T10:00", "Red", "Blue"), ("enough", "2026-01-05T20:00", "Red", "Blue"),
             ("new team", "2026-01-06T20:00", "Red", "Green")]
    data = pd.DataFrame(rows, columns=["map_uid", "datetime_utc", "team1", "team2"]).assign(is_dlns=True, has_draft=True)
    data["map_uid"] += data.groupby("map_uid").cumcount().astype(str)
    data["series_uid"] = data["map_uid"]
    assert list(like_our_site(data)["map_uid"]) == ["enough0"]
