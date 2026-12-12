# FitMetric

FitMetric is a browser-based adult measurement dashboard. It runs with plain HTML, CSS and JavaScript. No build, account or server API is required.

## Run locally

Open **index.html** or use VS Code Live Server. For stable local storage, serve the project from the same origin each time. For example, run `python -m http.server 8000` and open http://localhost:8000.

## Explore the dashboard

1. Replace the example height and weight. Switching units converts existing entries. Submit to update the current reading.
2. Open **Calories** and add age, sex and daily activity. **Nutrition** reuses these inputs. Adjust protein and fat to see grams and remaining carbohydrates.
3. **Body composition** estimates fat mass and lean mass. It cannot measure muscle directly.
4. In **Goals**, set a target to record the current weight as the starting point. Enter a new weight and select **Update progress**. Restarting replaces the previous starting point.
5. **Save reading** records weight and BMI. After two saves, open **History** to compare weight or BMI over the last 7, 30 or 90 entries. Readings are equally spaced regardless of date.
6. The moon toggles dark mode. Use the printer icon to print or save the current result as a PDF.

## Privacy

Saving a reading stores weight, BMI and time. Setting a goal stores starting and target weights separately. The theme preference is stored on change. All three use browser local storage. Anyone sharing the browser profile can see saved data. Delete individual readings in History and clear the goal separately. Reset only clears the form back to examples. Local files and private browsing may restrict storage.

## Methods and limits

- [Adult BMI categories](https://www.cdc.gov/bmi/adult-calculator/bmi-categories.html) apply from age 20. The optional Asian preset retains the original project's thresholds of 18.5, 23, 25 and 30.
- [Mifflin–St Jeor](https://pubmed.ncbi.nlm.nih.gov/2305711/) estimates resting energy for ages 20–78 here. This approximates basal needs. The activity factors 1.4, 1.6, 1.8 and 2.0 are illustrative multipliers. [Physical activity level](https://www.fao.org/4/T1970E/t1970e02.htm) relates total to basal expenditure.
- The example macro split starts at 20% protein, 50% carbohydrate and 30% fat. Sliders use [adult macronutrient ranges](https://odphp.health.gov/sites/default/files/2019-09/2015-2020_Dietary_Guidelines.pdf#page=116). Grams use 4, 4 and 9 kcal/g respectively.
- The [Deurenberg adult equation](https://pubmed.ncbi.nlm.nih.gov/2043597/) approximates body fat. Lean mass is weight minus estimated fat mass.

These estimates are for general information. They cannot diagnose a condition or determine an individual diet. Energy estimates exclude pregnancy and breastfeeding.

## Regression checks

Run `node tests/dashboard.cjs` in the project root. The dependency-free tests simulate form controls and local storage. They cover unit conversion, BMI boundaries, profile requirements, both energy equations, macro adjustments, body composition, gain and loss goals, history and theme selection. Browser rendering and print layout need separate visual testing.
