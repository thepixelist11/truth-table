#!/usr/bin/env node

// TODO: Insert parens without redundancy in ast_to_string.
// TODO: Allow custom aliases like (bin)NAND -> !(A and B)
// TODO: Simplification of expressions.
// TODO: Simplify simplification code using pattern matching

import util from "util";
import { Console } from 'console';
import { Transform } from 'stream';

function is_whitespace(char: string) {
    return /^[ \n\t\v\r]+$/.test(char);
}

function is_alpha(char: string) {
    return /^[a-zA-Z]+$/.test(char);
}

// A little helper function to print an AST with more depth.
function print_ast(ast: ASTNode, depth = 12) {
    console.log(util.inspect(ast, { showHidden: false, depth: depth, colors: true }))
}

function reverse_map<T, K>(map: Map<T, K>): Map<T, K> {
    const arr: [T, K][] = Array.from(map).reverse();
    let result: Map<T, K> = new Map();

    for (const e of arr) {
        result.set(...e);
    }

    return result;
}

const EOL_CHAR = "$";
const PREFIX_PRECEDENCE = 7;

enum TokenType {
    TOK_LPAREN,
    TOK_RPAREN,
    TOK_NOT,
    TOK_AND,
    TOK_OR,
    TOK_XOR,
    TOK_IMPL,
    TOK_IFF,
    TOK_FALSE,
    TOK_TRUE,
    TOK_IDENT,
    TOK_ILLEGAL,
    TOK_EOL,
};

const TokenTypeMap: { [key: string]: TokenType } = {
    "(": TokenType.TOK_LPAREN,
    "[": TokenType.TOK_LPAREN,

    ")": TokenType.TOK_RPAREN,
    "]": TokenType.TOK_RPAREN,

    "!": TokenType.TOK_NOT,
    "~": TokenType.TOK_NOT,
    "not": TokenType.TOK_NOT,
    "¬": TokenType.TOK_NOT,

    "∧": TokenType.TOK_AND,
    "&": TokenType.TOK_AND,
    "&&": TokenType.TOK_AND,
    "and": TokenType.TOK_AND,

    "∨": TokenType.TOK_OR,
    "|": TokenType.TOK_OR,
    "||": TokenType.TOK_OR,
    "or": TokenType.TOK_OR,

    "⊕": TokenType.TOK_XOR,
    "xor": TokenType.TOK_XOR,
    "^": TokenType.TOK_XOR,

    "implies": TokenType.TOK_IMPL,
    "impl": TokenType.TOK_IMPL,
    "->": TokenType.TOK_IMPL,
    "=>": TokenType.TOK_IMPL,
    "→": TokenType.TOK_IMPL,
    "⇒": TokenType.TOK_IMPL,

    "iff": TokenType.TOK_IFF,
    "equiv": TokenType.TOK_IFF,
    "<->": TokenType.TOK_IFF,
    "<=>": TokenType.TOK_IFF,
    "↔": TokenType.TOK_IFF,
    "⇔": TokenType.TOK_IFF,

    "0": TokenType.TOK_FALSE,
    "false": TokenType.TOK_FALSE,

    "1": TokenType.TOK_TRUE,
    "true": TokenType.TOK_TRUE,
}

type NormalizedTokenLiteralType = { [key in TruthTableOutputFormat]: string | null };

const NormalizedTokenLiterals: { [key: string]: NormalizedTokenLiteralType } = {
    [TokenType.TOK_LPAREN]: {
        "text": null,
        "csv": null,
        "latex": null,
        "typst": null,
        "table": null,
        "md": null,
    },
    [TokenType.TOK_RPAREN]: {
        "text": null,
        "csv": null,
        "latex": null,
        "typst": null,
        "table": null,
        "md": null,
    },
    [TokenType.TOK_NOT]: {
        "text": "!",
        "csv": "!",
        "latex": "\\neg",
        "typst": "not",
        "table": "!",
        "md": "!",
    },
    [TokenType.TOK_AND]: {
        "text": "&",
        "csv": "&",
        "latex": "\\land",
        "typst": "and",
        "table": "&",
        "md": "&",
    },
    [TokenType.TOK_OR]: {
        "text": "|",
        "csv": "|",
        "latex": "\\lor",
        "typst": "or",
        "table": "|",
        "md": "|",
    },
    [TokenType.TOK_XOR]: {
        "text": "^",
        "csv": "^",
        "latex": "\\xor",
        "typst": "xor",
        "table": "^",
        "md": "^",
    },
    [TokenType.TOK_IMPL]: {
        "text": "=>",
        "csv": "=>",
        "latex": "\\implies",
        "typst": "=>",
        "table": "=>",
        "md": "=>",
    },
    [TokenType.TOK_IFF]: {
        "text": "<=>",
        "csv": "<=>",
        "latex": "\\Leftrightarrow",
        "typst": "<=>",
        "table": "<=>",
        "md": "<=>",
    },
    [TokenType.TOK_TRUE]: {
        "text": "true",
        "csv": "true",
        "latex": "\\text{true}",
        "typst": "\"true\"",
        "table": "true",
        "md": "true",
    },
    [TokenType.TOK_FALSE]: {
        "text": "false",
        "csv": "false",
        "latex": "\\text{false}",
        "typst": "\"false\"",
        "table": "false",
        "md": "false",
    },
    [TokenType.TOK_IDENT]: {
        "text": null,
        "csv": null,
        "latex": null,
        "typst": null,
        "table": null,
        "md": null,
    },
    [TokenType.TOK_ILLEGAL]: {
        "text": null,
        "csv": null,
        "latex": null,
        "typst": null,
        "table": null,
        "md": null,
    },
    [TokenType.TOK_EOL]: {
        "text": "$",
        "csv": "$",
        "latex": "$",
        "typst": "$",
        "table": "$",
        "md": "$",
    },
} as const;

type Token = {
    type: TokenType,
    literal: string,
};

interface ASTNode {
    tok: Token;
};

function is_binary_op_node(node: ASTNode): node is BinaryOpNode { return ast_node_type(node) === ASTNodeType.BINARY_OP; }
function is_unary_op_node(node: ASTNode): node is UnaryOpNode { return ast_node_type(node) === ASTNodeType.UNARY_OP; }
function is_constant_node(node: ASTNode): node is ConstantNode { return ast_node_type(node) === ASTNodeType.CONSTANT; }
function is_variable_node(node: ASTNode): node is VariableNode { return ast_node_type(node) === ASTNodeType.VARIABLE; }

enum ASTNodeType {
    ILLEGAL,
    VARIABLE,
    CONSTANT,
    UNARY_OP,
    BINARY_OP,
};

class VariableNode implements ASTNode {
    constructor(public tok: Token) { }
};

class ConstantNode implements ASTNode {
    constructor(public tok: Token) { }

    static create(type: TokenType) {
        const tok: Token = { type: type, literal: default_literal(type)! }
        return new ConstantNode(tok);
    }
};

type UnaryOpNodeOperator = typeof NormalizedTokenLiterals[TokenType.TOK_NOT]["text"];
class UnaryOpNode implements ASTNode {
    constructor(public tok: Token, public operator: UnaryOpNodeOperator, public right: ASTNode) { };
}

type BinaryOpNodeOperator =
    typeof NormalizedTokenLiterals[TokenType.TOK_AND]["text"] |
    typeof NormalizedTokenLiterals[TokenType.TOK_OR]["text"] |
    typeof NormalizedTokenLiterals[TokenType.TOK_XOR]["text"] |
    typeof NormalizedTokenLiterals[TokenType.TOK_IMPL]["text"] |
    typeof NormalizedTokenLiterals[TokenType.TOK_IFF]["text"];
class BinaryOpNode implements ASTNode {
    constructor(public tok: Token, public operator: BinaryOpNodeOperator, public left: ASTNode, public right: ASTNode) { };
}

interface PrefixParselet {
    parse(parser: Parser, token: Token): ASTNode;
};

interface InfixParselet {
    precedence: number;
    parse(parser: Parser, left: ASTNode, token: Token): ASTNode;
}

class IdentifierParselet implements PrefixParselet {
    parse(parser: Parser, token: Token): ASTNode {
        return new VariableNode(token);
    }
}

class ConstantParselet implements PrefixParselet {
    parse(parser: Parser, token: Token): ASTNode {
        return new ConstantNode(token);
    }
}

class PrefixOperatorParselet implements PrefixParselet {
    parse(parser: Parser, token: Token): ASTNode {
        const right = parser.parse(PREFIX_PRECEDENCE);
        return new UnaryOpNode(token, default_literal(TokenType.TOK_NOT), right);
    }
}

class GroupingParselet implements PrefixParselet {
    parse(parser: Parser, token: Token): ASTNode {
        const expr = parser.parse();
        if (parser.cur.type !== TokenType.TOK_RPAREN) {
            throw new Error("Expected ')' after expression");
        }
        parser.advance();
        return expr;
    }
}

class BinaryOperatorParselet implements InfixParselet {
    constructor(public precedence: number, public operator: BinaryOpNodeOperator, private right_associative = false) { }

    parse(parser: Parser, left: ASTNode, token: Token): ASTNode {
        const next_precedence = this.precedence - (this.right_associative ? 1 : 0);
        const right = parser.parse(next_precedence);
        return new BinaryOpNode(token, this.operator, left, right);
    }
}

type Vars = { [key: string]: boolean };

class Lexer {
    private str: string = "";
    private count: number = 0;

    private get cur() {
        return this.str[this.count];
    }

    private advance() {
        return this.str[this.count++];
    }

    private read_next() {
        return this.str[++this.count];
    }

    private skip_whitespace() {
        while (is_whitespace(this.cur)) {
            this.read_next();
        }
    }

    private lookup_token_type(ident: string) {
        if (ident === EOL_CHAR) return TokenType.TOK_EOL;

        return TokenTypeMap[ident.toLowerCase()] ?? TokenType.TOK_IDENT;
    }

    private read_ident(current_ident = "", starting_alpha = false): string {
        if (this.count >= this.str.length) { return current_ident ?? EOL_CHAR; }

        const ch = this.advance();
        if (is_whitespace(ch)) { return current_ident; }
        if (!is_alpha(ch) && starting_alpha) { this.count--; return current_ident; }

        if (current_ident.length == 0 && is_alpha(ch)) {
            starting_alpha = true;
        }

        current_ident += ch;

        if (TokenTypeMap[current_ident] !== undefined) {
            return current_ident;
        }

        return this.read_ident(current_ident, starting_alpha);
    }

    private read_token(): Token {
        let tok: Token = { type: TokenType.TOK_ILLEGAL, literal: "" };

        if (this.count >= this.str.length) {
            return {
                type: TokenType.TOK_EOL,
                literal: ""
            };
        }

        const ident = this.read_ident();
        tok.type = this.lookup_token_type(ident);
        tok.literal = ident;

        return tok;
    }

    private normalize_token(token: Token, output: TruthTableOutputFormat = "text") {
        token.literal = NormalizedTokenLiterals[token.type][output] ?? token.literal;
        return token;
    }

    lex(str: string) {
        this.count = 0;
        this.str = str;

        let tokens: Token[] = [];

        let last_token: Token = { type: TokenType.TOK_EOL, literal: EOL_CHAR }
        do {
            this.skip_whitespace();
            last_token = this.read_token();

            if (last_token.type == TokenType.TOK_ILLEGAL) {
                console.log(`Illegal token encountered: ${last_token.literal}`);
                break;
            }

            last_token = this.normalize_token(last_token);
            tokens.push(last_token);
        } while (last_token.type != TokenType.TOK_EOL)

        return tokens;
    }
};

class Parser {
    private tokens: Token[] = [];
    private count: number = 0;

    constructor(toks: Token[]) {
        this.tokens = toks;

        this.prefix_table.set(TokenType.TOK_IDENT, new IdentifierParselet());
        this.prefix_table.set(TokenType.TOK_TRUE, new ConstantParselet());
        this.prefix_table.set(TokenType.TOK_FALSE, new ConstantParselet());
        this.prefix_table.set(TokenType.TOK_NOT, new PrefixOperatorParselet());
        this.prefix_table.set(TokenType.TOK_LPAREN, new GroupingParselet());

        this.infix_table.set(TokenType.TOK_AND, new BinaryOperatorParselet(3, default_literal(TokenType.TOK_AND)));
        this.infix_table.set(TokenType.TOK_OR, new BinaryOperatorParselet(2, default_literal(TokenType.TOK_OR)));
        this.infix_table.set(TokenType.TOK_XOR, new BinaryOperatorParselet(2, default_literal(TokenType.TOK_XOR)));
        this.infix_table.set(TokenType.TOK_IMPL, new BinaryOperatorParselet(1, default_literal(TokenType.TOK_IMPL)));
        this.infix_table.set(TokenType.TOK_IFF, new BinaryOperatorParselet(1, default_literal(TokenType.TOK_IFF)));
    }

    get cur() {
        return this.tokens[this.count] ?? { type: TokenType.TOK_EOL, literal: EOL_CHAR };
    }

    advance() {
        return this.tokens[this.count++] ?? { type: TokenType.TOK_EOL, literal: EOL_CHAR };
    }

    private get_precedence(type: TokenType): number {
        const infix = this.infix_table.get(type);
        return infix ? infix.precedence : 0;
    }

    parse(precedence = 0): ASTNode {
        let token = this.advance();
        const prefix = this.prefix_table.get(token.type);

        if (!prefix) {
            throw new Error(`No prefix parselet defined for ${TokenType[token.type]}`);
        }

        let left = prefix.parse(this, token);

        while (precedence < this.get_precedence(this.cur.type)) {
            token = this.advance();
            const infix = this.infix_table.get(token.type);

            if (!infix) {
                throw new Error(`No infix parselet for ${TokenType[token.type]}`);
            }

            left = infix.parse(this, left, token);
        }

        return left;
    }

    prefix_table: Map<TokenType, PrefixParselet> = new Map();
    infix_table: Map<TokenType, InfixParselet> = new Map();
};

function ast_node_type(ast: ASTNode) {
    if (ast instanceof VariableNode) return ASTNodeType.VARIABLE;
    if (ast instanceof ConstantNode) return ASTNodeType.CONSTANT;
    if (ast instanceof UnaryOpNode) return ASTNodeType.UNARY_OP;
    if (ast instanceof BinaryOpNode) return ASTNodeType.BINARY_OP;
    return ASTNodeType.ILLEGAL;
}

function simplify_binary_expr(ast: BinaryOpNode) {
    switch (ast.operator) {
        case default_literal(TokenType.TOK_AND):
            return simplify_and_expr(ast);
        case default_literal(TokenType.TOK_OR):
            return simplify_or_expr(ast);
        case default_literal(TokenType.TOK_XOR):
            console.log("xor");
            break;
        case default_literal(TokenType.TOK_IMPL):
            console.log("impl");
            break;
        case default_literal(TokenType.TOK_IFF):
            console.log("iff");
            break;
        default: break;
    }

    return ast;
}

function default_literal(tok: TokenType) {
    return NormalizedTokenLiterals[tok]["text"];
}

function simplify_and_expr(ast: BinaryOpNode): ASTNode {
    const node_types = [ast_node_type(ast.left), ast_node_type(ast.right)];

    // Left and right are both constants. e.g. ( true and false ) = ( false )
    if (node_types[0] === node_types[1] && is_constant_node(ast.left)) {
        if (
            (ast.left as ConstantNode).tok.type === TokenType.TOK_TRUE &&
            (ast.right as ConstantNode).tok.type === TokenType.TOK_TRUE
        ) {
            return ConstantNode.create(TokenType.TOK_TRUE);
        } else {
            return ConstantNode.create(TokenType.TOK_FALSE);
        }
    }

    // Left and right are both the same variable. e.g. ( A and A ) = ( A )
    if (
        node_types[0] === node_types[1] &&
        is_variable_node(ast.left) &&
        (ast.left as VariableNode).tok.literal === (ast.right as VariableNode).tok.literal
    ) {
        return new VariableNode(ast.left.tok);
    }

    // One is a constant, one is a variable. e.g. ( A and TRUE ) = ( A )
    if (
        node_types.includes(ASTNodeType.CONSTANT) &&
        node_types.includes(ASTNodeType.VARIABLE)
    ) {
        let const_node = (node_types[0] === ASTNodeType.CONSTANT ? ast.left : ast.right) as ConstantNode;
        let var_node = (node_types[0] === ASTNodeType.VARIABLE ? ast.left : ast.right) as VariableNode;

        if (const_node.tok.type === TokenType.TOK_TRUE) {
            return new VariableNode(var_node.tok);
        } else {
            return ConstantNode.create(TokenType.TOK_FALSE);
        }
    }

    return ast;
}

function simplify_or_expr(ast: BinaryOpNode): ASTNode {
    const node_types = [ast_node_type(ast.left), ast_node_type(ast.right)];

    // Left and right are both constants. e.g. ( true or false ) = ( true )
    if (node_types[0] === node_types[1] && is_constant_node(ast.left)) {
        if (
            (ast.left as ConstantNode).tok.type === TokenType.TOK_TRUE ||
            (ast.right as ConstantNode).tok.type === TokenType.TOK_TRUE
        ) {
            return ConstantNode.create(TokenType.TOK_TRUE);
        } else {
            return ConstantNode.create(TokenType.TOK_FALSE);
        }
    }

    // Left and right are both the same variable. e.g. ( A or A ) = ( A )
    if (
        node_types[0] === node_types[1] &&
        is_variable_node(ast.left) &&
        (ast.left as VariableNode).tok.literal === (ast.right as VariableNode).tok.literal
    ) {
        return new VariableNode(ast.left.tok);
    }

    // One is a constant, one is a variable. e.g. ( A or TRUE ) = ( A )
    if (
        node_types.includes(ASTNodeType.CONSTANT) &&
        node_types.includes(ASTNodeType.VARIABLE)
    ) {
        let const_node = (node_types[0] === ASTNodeType.CONSTANT ? ast.left : ast.right) as ConstantNode;
        let var_node = (node_types[0] === ASTNodeType.VARIABLE ? ast.left : ast.right) as VariableNode;

        if (const_node.tok.type === TokenType.TOK_TRUE) {
            return ConstantNode.create(TokenType.TOK_TRUE);
        } else {
            return new VariableNode(var_node.tok);
        }
    }

    return ast;
}

function get_ast_var_names(ast: ASTNode, result: Set<string> = new Set()) {
    if (ast instanceof VariableNode) {
        result.add(ast.tok.literal);
    } else if (ast instanceof UnaryOpNode) {
        get_ast_var_names(ast.right, result);
    } else if (ast instanceof BinaryOpNode) {
        get_ast_var_names(ast.left, result);
        get_ast_var_names(ast.right, result);
    } else if (ast instanceof ConstantNode) {
        return Array.from(result);
    } else {
        throw new Error(`Unknown AST node type: ${ast}`);
    }

    return Array.from(result);
}

function xor(a: boolean, b: boolean) {
    return (a || b) && !(a || b);
}

function iff(a: boolean, b: boolean) {
    return a == b;
}

function implies(a: boolean, b: boolean) {
    return !a || b;
}

function ast_to_string(ast: ASTNode, result = ""): string {
    if (ast instanceof VariableNode || ast instanceof ConstantNode) {
        result += (ast.tok.literal ?? "undef_var");
    }

    if (ast instanceof UnaryOpNode) {
        result = `${ast.operator}(${ast_to_string(ast.right, result)})`;
    }

    if (ast instanceof BinaryOpNode) {
        result = `(${ast_to_string(ast.left)} ${ast.operator} ${ast_to_string(ast.right)})`
    }

    return result;
}

function get_all_intermediates(ast: ASTNode, include_vars: boolean = false, include_final: boolean = true, result: Map<string, ASTNode> = new Map()) {
    if (ast instanceof ConstantNode) { return result; }
    if (ast instanceof VariableNode && !include_vars) { return result; }

    if (include_final) {
        result.set(ast_to_string(ast), ast);
    }

    if (ast instanceof UnaryOpNode) {
        result = get_all_intermediates(ast.right, include_vars, true, result);
    }

    if (ast instanceof BinaryOpNode) {
        result = get_all_intermediates(ast.left, include_vars, true, result);
        result = get_all_intermediates(ast.right, include_vars, true, result);
    }

    return result;
}

function evaluate_ast(ast: ASTNode, variables: Vars): boolean {
    if (ast instanceof VariableNode) {
        return variables[ast.tok.literal] ?? false;
    }

    if (ast instanceof ConstantNode) {
        return ast.tok.type == TokenType.TOK_TRUE ? true : false;
    }

    if (ast instanceof UnaryOpNode) {
        let f = (right: boolean) => false;

        switch (ast.operator) {
            case "!":
                f = (right: boolean) => !right;
                break;
            default:
                throw new Error(`Failed to evaulate AST. Operator ${ast.operator} has undefined behaviour.`);
        }

        return f(evaluate_ast(ast.right, variables));
    }

    if (ast instanceof BinaryOpNode) {
        let f = (left: boolean, right: boolean) => false;

        switch (ast.operator) {
            case "&":
                f = (left: boolean, right: boolean) => left && right;
                break;
            case "|":
                f = (left: boolean, right: boolean) => left || right;
                break;
            case "^":
                f = (left: boolean, right: boolean) => xor(left, right);
                break;
            case "=>":
                f = (left: boolean, right: boolean) => implies(left, right);
                break;
            case "<=>":
                f = (left: boolean, right: boolean) => iff(left, right);
                break;
        }

        return f(evaluate_ast(ast.left, variables), evaluate_ast(ast.right, variables));
    }

    throw new Error(`Unknown AST node type: ${ast}`);
}

function boolean_to_string(bool: boolean) {
    return bool ? "T" : "F";
}

function escape_RegExp(str: string): string {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function expression_to_output_format(str: string, output: TruthTableOutputFormat, input: TruthTableOutputFormat = "text") {
    for (const e in NormalizedTokenLiterals) {
        if (NormalizedTokenLiterals[e][input] == null) continue;
        if (NormalizedTokenLiterals[e][output] == null) continue;

        str = str.replace(
            RegExp(escape_RegExp(NormalizedTokenLiterals[e][input]), "gi"),
            NormalizedTokenLiterals[e][output]
        );
    }

    return str;
}

const fmt_options = ["table", "text", "csv", "md", "typst", "latex"] as const;
type TruthTableOutputFormat = typeof fmt_options[number];
class TruthTable {
    constructor(public results: TruthTableData) { };

    print(format: TruthTableOutputFormat = "text") {
        switch (format) {
            case "table":
                return this.print_table();
            case "text":
                return this.print_text();
            case "csv":
                return this.print_csv();
            case "md":
                return this.print_md();
            case "typst":
                return this.print_typst();
            case "latex":
                return this.print_latex();
        }
    }

    get_tabular_data(output: TruthTableOutputFormat = "text") {
        const data = this.results.map(e => {
            let vars: { [key: string]: string } = {};
            for (const v in e.vars) {
                vars[expression_to_output_format(v, output)] = boolean_to_string(e.vars[v]);
            }

            let interms: { [key: string]: string } = {};
            for (const interm of e.intermediates) {
                interms[expression_to_output_format(interm[0], output)] = boolean_to_string(interm[1]);
            }

            let res: { [key: string]: string } = {
                [expression_to_output_format(e.result.str, output)]: boolean_to_string(e.result.val)
            };

            return { ...vars, ...interms, ...res };
        })

        return data;
    }

    private print_table() {
        console.table(this.get_tabular_data("table"));
    }

    private print_text() {
        const data = this.get_tabular_data("text");

        const ts = new Transform({ transform(chunk, enc, cb) { cb(null, chunk) } });
        const logger = new Console({ stdout: ts });
        logger.table(data);
        const table = (ts.read() || "").toString();

        let result = "";

        for (let row of table.split(/[\r\n]+/)) {
            let r = row.replace(/[^┬]*┬/, "┌");
            r = r.replace(/^├─*┼/, "├");
            r = r.replace(/│[^│]*/, "");
            r = r.replace(/^└─*┴/, "└");
            r = r.replace(/'/g, " ");
            result += `${r}\n`;
        }

        console.log(result);
    }

    private print_latex() {
        const data = this.get_tabular_data("latex");

        const column_count = Object.keys(data[0]).length;
        const column_data = "|" + "c|".repeat(column_count);

        const escape = (text: string) => text.replace(/&/g, '\\&');

        const headers = Object.keys(data[0]).map(escape);

        let result = "";
        result += `\\begin{tabular}{ ${column_data} }\n`;
        result += "  \\hline\n";

        result += "  " + headers.map(s => `$${s}$`).join(" & ") + " \\\\\n";
        result += "  \\hline\n";

        for (const row of data) {
            const values = headers.map((_, i) => escape(String(Object.values(row)[i])));
            result += "  " + values.join(" & ") + " \\\\\n";
        }

        result += "  \\hline\n";
        result += "\\end{tabular}";

        console.log(result);
    }

    private print_typst() {
        const data = this.get_tabular_data("typst");

        const variable_count = Object.keys(this.results[0].vars).length;
        const intermediate_count = this.results[0].intermediates.size;
        const column_count = Object.keys(data[0]).length;
        const column_data = "auto, ".repeat(column_count - 1) + "auto";
        const headers = Object.keys(data[0]);

        let result = "";
        result += "#table(\n";
        result += `  columns: (${column_data}),\n`;
        result += `  inset: 5pt,\n`;
        result += `  stroke: none,\n`;
        result += `  align: horizon,\n\n`;
        // Only show second vline for intermediate_count > 0.
        result += "  " + [
            ...headers.splice(0, variable_count),
            "table.vline()",
            ...headers.splice(0, intermediate_count),
            ...(
                intermediate_count > 0 ?
                    [
                        "table.vline()",
                        ...headers
                    ] : [...headers]
            ),
        ].map((s, i) => (
            i == variable_count ||
            (i == intermediate_count + variable_count + 1 && intermediate_count > 0)
        ) ? s : `$ ${s} $`).join(", ") + ",\n";

        result += `  table.hline(),\n`;
        for (const row of data) {
            result += "  " + Object.values(row).map(s => `$ ${s} $`).join(", ") + ",\n";
        }
        result += ")";

        console.log(result);
    }

    private print_md() {
        throw new Error("Method not implemented.");
    }

    private print_csv() {
        const data = this.get_tabular_data("csv");

        let result = "";
        const headers = Object.keys(data[0]);
        result += headers.join(",");
        result += "\n";

        for (const row of data) {
            for (const col in row) {
                result += `${row[col]},`;
            }
            result = result.substring(0, result.length - 1) + "\n";
        }

        console.log(result)
    }
}

type TruthTableData = {
    vars: Vars,
    intermediates: Map<string, boolean>,
    result: { str: string, val: boolean },
}[];

class TruthTableGenerator {
    private variables: Vars = {};

    generate(str: string, intermediates: boolean): TruthTable;
    generate(toks: Token[], intermediates: boolean): TruthTable;
    generate(ast: ASTNode, intermediates: boolean): TruthTable;
    generate(arg: string | Token[] | ASTNode, intermediates: boolean = true) {
        // Make sure theres an AST to use
        let ast: ASTNode;
        if (Array.isArray(arg)) {
            ast = new Parser(arg).parse();
        } else if (typeof arg === "string") {
            const toks = new Lexer().lex(arg);
            ast = new Parser(toks).parse();
        } else {
            ast = arg;
        }

        let var_names = get_ast_var_names(ast);
        for (const name of var_names) {
            this.variables[name] = false;
        }

        const interm_keys = reverse_map(get_all_intermediates(ast, false, false));

        const N = var_names.length;
        const rows = 1 << N;

        let results: TruthTableData = [];

        for (let mask = 0; mask < rows; mask++) {
            let i = 0;
            for (const v of var_names) {
                // Counting in binary with a twist :)
                this.variables[v] = !((mask >> (N - 1 - (i++))) & 1);
            }

            let interms = new Map<string, boolean>();
            if (intermediates) {
                for (const interm of interm_keys) {
                    interms.set(interm[0], evaluate_ast(interm[1], this.variables));
                }
            }

            results.push({
                vars: structuredClone(this.variables),
                intermediates: interms,
                result: {
                    str: ast_to_string(ast),
                    val: evaluate_ast(ast, this.variables)
                },
            });
        }

        return new TruthTable(results);
    }
}

export const tt_tools = {
    generate_truth_table: (str: string) => {
        const lexer = new Lexer();
        const toks = lexer.lex(str);
        const ast = new Parser(toks).parse();
        const tt_gen = new TruthTableGenerator();
        return tt_gen.generate(ast, true);
    },
    expression_to_output_format,
};

// =====================================================


if (process.argv.length <= 2) {
    console.log("Usage: tt.js [expression] [output-format]");
    process.exit(1);
}

const [str, fmt] = process.argv.slice(2);

if (str === "") {
    console.log("Usage: tt.js [expression] [output-format]");
    console.log("Please enter a logical expression.");
    process.exit(1);
}

if (!fmt_options.includes((fmt ?? "text") as TruthTableOutputFormat)) {
    console.log(`Output format: "${fmt}" not recognized.`);
    console.log(`Please select one of ${fmt_options.join(", ")}`);
    process.exit(1);
}

const lexer = new Lexer();
const toks = lexer.lex(str);
const ast = new Parser(toks).parse();

const tt_gen = new TruthTableGenerator();
const table = tt_gen.generate(ast, true);

table.print((fmt ?? "text") as TruthTableOutputFormat);
