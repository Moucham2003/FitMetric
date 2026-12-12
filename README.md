# FitMetric

A responsive adult BMI dashboard built with HTML, CSS and JavaScript.

Open **index.html** in a modern browser. For a consistent browser storage origin during development, run `python -m http.server 8000` in the project directory and visit http://localhost:8000.

## Try it

1. Replace the example values with your height and weight. Switch units to convert existing measurements.
2. Expand **Additional details** for optional estimates and the alternate BMI thresholds.
3. Select **Calculate BMI**, then **Save reading** to record the result. Open **History** to delete readings or view a trend after two saves.
4. Use the printer button to print the result or choose Save as PDF in your browser.

## Privacy and limits

Only weight, BMI and the timestamp are stored in browser local storage when you save. Other people using the same browser profile can see them. Clearing site data removes the history. Storage may be restricted for local files or private browsing.

The default categories use the [CDC adult BMI ranges](https://www.cdc.gov/bmi/adult-calculator/bmi-categories.html) for ages 20+. The optional Asian preset retains this project's alternate thresholds of 18.5, 23, 25 and 30. BMI and formula estimates are screening information. They do not measure individual health risk or prescribe a target weight.

## Regression checks

Run `node tests/dashboard.cjs` from the project root. The tests use a minimal simulated form and storage to exercise calculations and history without a browser.
