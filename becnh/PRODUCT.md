# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Product Purpose

A standalone report for reviewing Sarvam Finance’s first model benchmark. Readers compare accuracy, API latency, and estimated usage cost, then inspect how the questions were labeled and where a model went off course.

## Users

The Sarvam Finance project team reviewing the agent’s tool plan and model choice.

## Capabilities and Constraints

- The report lives entirely in `becnh/` and opens locally in a browser.
- Case browsing covers English, Hindi, and Telugu, including romanized and code-mixed examples.
- It shows recorded benchmark data and synthetic prompts. API estimates include the repeated test calls and have the ₹20 cap as context.
- Keyboard navigation and light and dark reading modes are part of the report.

## Evidence on Hand

`benchmark-data.js` contains the measured summary, labeled cases, and recorded outputs available in the browser.
