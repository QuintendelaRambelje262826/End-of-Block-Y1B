# Iteration log

Everything we tried to predict who wins a Deadlock Night Shift map: what we did, the result, and what we learned. Every
iteration uses the same test setup, so the numbers can be compared.

**Our final model gets 71.7% of the 166 newest Night Shift maps right. The baseline, an Elo rating per team, gets 65.1%.**
The percentages are better too: a log loss of 0.567 instead of 0.627.

## Results

Log loss says how good the percentages are: lower is better, and always saying 50% gives 0.693. Accuracy is how often the
favourite won.

| | What we tried | Backtest: log loss (accuracy) | Difference with team Elo | Final test: log loss (accuracy) |
|---|---|---|---|---|
| 0 | Baseline: an Elo rating per team name | 0.633 (65.0%) | | 0.627 (65.1%) |
| 1 | [Logistic regression](dlns_win_predictor.ipynb) with 58 columns, by Colin | 0.692 (62.6%) | +0.016 to +0.107 | 0.605 (69.9%) |
| 2 | [An Elo rating per player](2_player_ratings.ipynb), by Angel | 0.585 (68.5%) | -0.071 to -0.026 | 0.581 (68.7%) |
| 3 | [Also learn from private games](3_private_games.ipynb), by Angel | 0.564 (66.5%) | -0.099 to -0.038 | 0.565 (68.7%) |
| 4 | [Better rules for the ratings](4_rating_rules.ipynb), without private games, by Angel | 0.569 (68.8%) | -0.093 to -0.035 | 0.567 (71.7%) |
| 5 | [The draft](5_draft.ipynb), by Angel. **This is our final model** | 0.568 (68.5%) | -0.096 to -0.035 | 0.567 (71.7%) |
| 6 | [Other models and ideas](6_other_ideas.ipynb), by Angel | 0.575 to 0.613 | | not tested, nothing was better |
| 7 | [Five other models](7_five_models.ipynb), for Quinten, by Claude | 0.564 to 0.576 | -0.103 to -0.021 | 0.563 to 0.578 (68.7% to 72.3%). As good as our final model, not better |
| 8 | [Tuning, k-fold and combining models](8_tuning_and_combining.ipynb), for Quinten, by Claude | other maps, see "On our site" | | nothing was better than our final model |

* **Backtest:** 340 Night Shift maps, October 2025 to August 2026. This is the test we choose with.
* **Final test:** the 166 Night Shift maps from September to December 2026. We ran it when all choices were made.
* **Difference with team Elo:** the 95% range of the difference in log loss on the backtest. When the whole range is below 0,
  the model is better and luck is an unlikely explanation. For our final model that is also true on the final test: -0.120
  to -0.006.

### On our site

The table above uses the players who really played. Our site knows less. It only gets the names of the teams, so it uses the
last known players, and it works with a file that was made the day before. It shows no chance when a team had played fewer
than 3 Night Shift maps. These are the scores for the maps that it does show:

| | Backtest (251 maps) | Final test (122 maps) |
|---|---|---|
| Team Elo | 0.643 (63.3%) | 0.588 (68.0%) |
| Our model on the site | 0.603 (67.3%) | 0.580 (69.7%) |
| 95% range of the difference in log loss | -0.067 to -0.015 | -0.062 to +0.053 |
| Our model on the site, if it knew the line-ups | 0.597 (68.9%) | 0.549 (69.7%) |

On the backtest the site is clearly better than the team Elo. On the final test the difference is so small that it can be luck.
The percentages can be trusted: over these 373 maps, what the site said and what happened are almost the same (notebook 5).

**Is it the best model of the team for the site?** Yes, as far as we can see. Iteration 8 compared everybody's models in exactly
this situation, also on the other pro maps where the site would know enough about both teams. The table has the log loss, lower
is better:

| | Night Shift, final test (122 maps) | All pro maps, final test (472 maps) |
|---|---|---|
| **Our final model, by Angel (iteration 5), on the site** | 0.580 | **0.445** |
| The same without the draft, by Angel (iteration 4) | 0.583 | 0.449 |
| Best single model of iteration 7 | 0.582 (support vector machine) | 0.446 (gradient boosting) |
| Average of three rating systems, the challenger of iteration 8 | 0.581 | 0.449 |
| Logistic regression, by Colin (iteration 1) | 0.613 | 0.535 |
| Team Elo (iteration 0) | 0.599 | 0.512 |

Iteration 3 is not in it, because the private games are not in Git. The team Elo is a bit worse here than in the table above,
because here it also works with a file of the day before. The differences at the top are too small to prove anything on
122 maps. The final model stays because nothing is clearly better, and it is the easiest one to explain.

## What we learned

1. **Logistic regression.** It looked good on the final test, but with 166 maps that can be luck. On the backtest it was worse
   than the team Elo, because the columns of brand-new heroes were blown up by the scaling. We need more than 166 maps to
   choose a model.
2. **A rating per player.** The biggest step. More than half of the experienced players have had 4 or more team names, and
   a rating per team name starts again every time.
3. **Private games.** They helped for Night Shift, but made other events between the same teams worse. Our first version
   also looked into the future by accident. We found that by deleting everything after a date and checking if older
   predictions changed.
4. **Better rules.** New players move faster, only the best three players count, and everyone moves a bit towards the level
   of their team. Every rule helps, and we don't need the private games anymore.
5. **The draft.** Who plays matters much more than which heroes they pick. A full draft changes the chance by 2 points on
   average.
6. **Other models and ideas.** More columns and more complicated models are worse. We have too few maps for them.
7. **Five other models.** A random forest, gradient boosting, a support vector machine, a rating system from the game of Go
   and a network that learns its own rating rules. All five end up at about the score of our final model. So another model is
   probably not what we need: more information and more maps could help. We also found that some columns of
   `model_dataset.csv` can know the result of a map that had not ended. Our final model doesn't use those columns.
8. **Tuning, k-fold and combining.** An average of three rating systems was better on the backtest, with a range completely below
   0. On the final test nothing was left of it. Choosing on the same maps that you score on gives a score that is too good, and
   the best of 20 settings has the same problem. Knowing who plays before the match probably helps more than another model: with
   the real line-ups the log loss is 0.015 lower on the maps that the site shows (95% range -0.037 to +0.002).

## How we work

1. Write down first what should get better, and how big a difference can still be luck.
2. Change one thing at a time. Keep it when it is clearly better, otherwise go back.
3. Choose on the backtest, never on the final test. If you keep trying things on the final test, you mostly keep luck.
4. Try to prove yourself wrong. Is there a group of maps where it gets worse? Can the model see something from the future?
5. A mistake becomes a test in `tests/`, so it can't come back.
6. Write down what did not work too.

These rules come from the [pstack playbooks](https://github.com/cursor/plugins/tree/main/pstack) of Lauren Tan. We only
used the ideas.

## Add your own iteration

Make a notebook in this folder, for example `9_your_idea.ipynb`. A model is a function: it gets the maps to learn from and
the maps to predict, and returns the chance that team 1 wins.

```python
import sys
sys.path.append('../src')
from evaluation import load_data, backtest, final_test, report

df = load_data()

def team_elo(train, test):
    return test['elo_win_prob']

def my_model(train, test):
    ...  # fit on train[columns] and train['team1_win'], and return one chance per row of test

report('team elo', backtest(df, team_elo))
report('my model', backtest(df, my_model), backtest(df, team_elo))
```

Want to build on our final model? `data/processed/strengths.csv` has the strength of both teams and the points of their
draft for every map. Notebook 6 shows how to add your own columns to it.

When you have made all your choices, run `final_test` once in the same way and add a row to the table above. An iteration
that is not better counts too, if you write down what you learned.

Ideas for a next iteration:
* **The line-ups.** On the final test this is where our site loses the most. Can we get them before the match, from the event
  page on Liquipedia or from the Night Shift crew?
* Only 6% of the maps between Night Shift teams are played between two regions. Are the ratings of Europe and North America
  comparable?
* Do the ratings have to move faster after a big update of the game?

## Also tried, without a notebook

We tested these on the backtest with an earlier version of the ratings. None of them is in the final model.

* **Ratings:** back to the average after a break, another K for big or small events, a rating for the team name on top, a big
  win counts for more, a rating with an uncertainty (like Glicko), a lower start for new players.
* **Players:** win rate, kills and souls in public games, hours played.
* **Draft:** a number per hero, pairs of heroes that work well together or against each other, bans, how often a player plays
  the hero, the roles in a team.
* **Match:** who won the previous map, days of rest, the map number, how long the six have played together.
* **Models:** the average of two models, only training on Night Shift maps, newer maps count for more.

Two ideas looked good, but we don't use them:
* **Experience** (how many pro maps the players have played) helped on top of the plain ratings of iteration 2. With the rules
  of iteration 4 it adds nothing for Night Shift, because new players already move faster.
* **All public games of the players** in the rating. As good for Night Shift and better for other tournaments, but it needs
  the match history of almost 2000 players and is much harder to explain.

*The parts about iterations 7 and 8 were written with the help of Claude Opus 5.6 (Anthropic, 2026).*
