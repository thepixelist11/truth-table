# Truth Table Generator

A Node.js CLI and library for parsing, evaluating, simplifying, and displaying logical expressions in multiple formats. Supports unary and binary logical operators and can output detailed truth tables with intermediate expressions.

---

## Features

- Parse logical expressions with standard operators:
  - NOT (`!`, `~`, `¬`, `not`)
  - AND (`&`, `&&`, `∧`, `and`)
  - OR (`|`, `||`, `∨`, `or`)
  - XOR (`^`, `⊕`, `xor`)
  - IMPLIES (`=>`, `->`, `implies`, `→`)
  - IFF / EQUIVALENT (`<=>`, `<->`, `iff`, `equiv`, `↔`)
- Simplify expressions involving constants and repeated variables.
- Generate and print truth tables in multiple formats:
  - `text` (console-friendly)
  - `table` (console.table)
  - `csv`
  - `latex`
  - `typst`
- Includes intermediate expression evaluation for detailed tables.

---

## Installation

Ensure Node.js is installed. Clone the repository:

```bash
git clone https://github.com/thepixelist11/truth-table.git
```

Run `npm run build` to build the script to the `bin` directory.

Finally, make it executable:

```bash
chmod +x ./bin/tt.js
```

---

## Usage

### CLI

```bash
./tt.js "A and (B or C)" text
```

- **Expression:** Any valid logical expression using supported operators.  
- **Output format:** One of `text`, `table`, `csv`, `md`, `typst`, `latex`. Defaults to `text`.

Example:

```bash
./tt.js "A and B" table
```

Outputs a table with all possible variable combinations and results.

---

### Library

Import the module in your Node.js project:

```ts
import { tt_tools } from "./tt.js";

const expression = "A and (B or C)";
const truthTable = tt_tools.generate_truth_table(expression);

// Print in text format
truthTable.print("text");

// Convert expression to another output format
const latexExpr = tt_tools.expression_to_output_format(expression, "latex");
console.log(latexExpr);
```

---

## Planned Improvements

- Automatic parenthesis insertion in string output without redundancy.
- Custom aliases for operators (e.g., `!(A and B)` as `NAND`).
- Enhanced simplification using pattern matching for all operators.
- Markdown output support.

---

## License

Open-source, MIT License.

