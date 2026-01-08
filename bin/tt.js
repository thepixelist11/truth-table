#!/usr/bin/env node
// TODO: Insert parens without redundancy in ast_to_string.
// TODO: Allow custom aliases like (bin)NAND -> !(A and B)
// TODO: Simplification of expressions.
// TODO: Simplify simplification code using pattern matching
import util from "util";
import { Console } from 'console';
import { Transform } from 'stream';
function is_whitespace(char) {
    return /^[ \n\t\v\r]+$/.test(char);
}
function is_alpha(char) {
    return /^[a-zA-Z]+$/.test(char);
}
// A little helper function to print an AST with more depth.
function print_ast(ast, depth = 12) {
    console.log(util.inspect(ast, { showHidden: false, depth: depth, colors: true }));
}
function reverse_map(map) {
    const arr = Array.from(map).reverse();
    let result = new Map();
    for (const e of arr) {
        result.set(...e);
    }
    return result;
}
const EOL_CHAR = "$";
const PREFIX_PRECEDENCE = 7;
var TokenType;
(function (TokenType) {
    TokenType[TokenType["TOK_LPAREN"] = 0] = "TOK_LPAREN";
    TokenType[TokenType["TOK_RPAREN"] = 1] = "TOK_RPAREN";
    TokenType[TokenType["TOK_NOT"] = 2] = "TOK_NOT";
    TokenType[TokenType["TOK_AND"] = 3] = "TOK_AND";
    TokenType[TokenType["TOK_OR"] = 4] = "TOK_OR";
    TokenType[TokenType["TOK_XOR"] = 5] = "TOK_XOR";
    TokenType[TokenType["TOK_IMPL"] = 6] = "TOK_IMPL";
    TokenType[TokenType["TOK_IFF"] = 7] = "TOK_IFF";
    TokenType[TokenType["TOK_FALSE"] = 8] = "TOK_FALSE";
    TokenType[TokenType["TOK_TRUE"] = 9] = "TOK_TRUE";
    TokenType[TokenType["TOK_IDENT"] = 10] = "TOK_IDENT";
    TokenType[TokenType["TOK_ILLEGAL"] = 11] = "TOK_ILLEGAL";
    TokenType[TokenType["TOK_EOL"] = 12] = "TOK_EOL";
})(TokenType || (TokenType = {}));
;
const TokenTypeMap = {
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
};
const NormalizedTokenLiterals = {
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
};
;
function is_binary_op_node(node) { return ast_node_type(node) === ASTNodeType.BINARY_OP; }
function is_unary_op_node(node) { return ast_node_type(node) === ASTNodeType.UNARY_OP; }
function is_constant_node(node) { return ast_node_type(node) === ASTNodeType.CONSTANT; }
function is_variable_node(node) { return ast_node_type(node) === ASTNodeType.VARIABLE; }
var ASTNodeType;
(function (ASTNodeType) {
    ASTNodeType[ASTNodeType["ILLEGAL"] = 0] = "ILLEGAL";
    ASTNodeType[ASTNodeType["VARIABLE"] = 1] = "VARIABLE";
    ASTNodeType[ASTNodeType["CONSTANT"] = 2] = "CONSTANT";
    ASTNodeType[ASTNodeType["UNARY_OP"] = 3] = "UNARY_OP";
    ASTNodeType[ASTNodeType["BINARY_OP"] = 4] = "BINARY_OP";
})(ASTNodeType || (ASTNodeType = {}));
;
class VariableNode {
    constructor(tok) {
        this.tok = tok;
    }
}
;
class ConstantNode {
    constructor(tok) {
        this.tok = tok;
    }
    static create(type) {
        const tok = { type: type, literal: default_literal(type) };
        return new ConstantNode(tok);
    }
}
;
class UnaryOpNode {
    constructor(tok, operator, right) {
        this.tok = tok;
        this.operator = operator;
        this.right = right;
    }
    ;
}
class BinaryOpNode {
    constructor(tok, operator, left, right) {
        this.tok = tok;
        this.operator = operator;
        this.left = left;
        this.right = right;
    }
    ;
}
;
class IdentifierParselet {
    parse(parser, token) {
        return new VariableNode(token);
    }
}
class ConstantParselet {
    parse(parser, token) {
        return new ConstantNode(token);
    }
}
class PrefixOperatorParselet {
    parse(parser, token) {
        const right = parser.parse(PREFIX_PRECEDENCE);
        return new UnaryOpNode(token, default_literal(TokenType.TOK_NOT), right);
    }
}
class GroupingParselet {
    parse(parser, token) {
        const expr = parser.parse();
        if (parser.cur.type !== TokenType.TOK_RPAREN) {
            throw new Error("Expected ')' after expression");
        }
        parser.advance();
        return expr;
    }
}
class BinaryOperatorParselet {
    constructor(precedence, operator, right_associative = false) {
        this.precedence = precedence;
        this.operator = operator;
        this.right_associative = right_associative;
    }
    parse(parser, left, token) {
        const next_precedence = this.precedence - (this.right_associative ? 1 : 0);
        const right = parser.parse(next_precedence);
        return new BinaryOpNode(token, this.operator, left, right);
    }
}
class Lexer {
    constructor() {
        this.str = "";
        this.count = 0;
    }
    get cur() {
        return this.str[this.count];
    }
    advance() {
        return this.str[this.count++];
    }
    read_next() {
        return this.str[++this.count];
    }
    skip_whitespace() {
        while (is_whitespace(this.cur)) {
            this.read_next();
        }
    }
    lookup_token_type(ident) {
        var _a;
        if (ident === EOL_CHAR)
            return TokenType.TOK_EOL;
        return (_a = TokenTypeMap[ident.toLowerCase()]) !== null && _a !== void 0 ? _a : TokenType.TOK_IDENT;
    }
    read_ident(current_ident = "", starting_alpha = false) {
        if (this.count >= this.str.length) {
            return current_ident !== null && current_ident !== void 0 ? current_ident : EOL_CHAR;
        }
        const ch = this.advance();
        if (is_whitespace(ch)) {
            return current_ident;
        }
        if (!is_alpha(ch) && starting_alpha) {
            this.count--;
            return current_ident;
        }
        if (current_ident.length == 0 && is_alpha(ch)) {
            starting_alpha = true;
        }
        current_ident += ch;
        if (TokenTypeMap[current_ident] !== undefined) {
            return current_ident;
        }
        return this.read_ident(current_ident, starting_alpha);
    }
    read_token() {
        let tok = { type: TokenType.TOK_ILLEGAL, literal: "" };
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
    normalize_token(token, output = "text") {
        var _a;
        token.literal = (_a = NormalizedTokenLiterals[token.type][output]) !== null && _a !== void 0 ? _a : token.literal;
        return token;
    }
    lex(str) {
        this.count = 0;
        this.str = str;
        let tokens = [];
        let last_token = { type: TokenType.TOK_EOL, literal: EOL_CHAR };
        do {
            this.skip_whitespace();
            last_token = this.read_token();
            if (last_token.type == TokenType.TOK_ILLEGAL) {
                console.log(`Illegal token encountered: ${last_token.literal}`);
                break;
            }
            last_token = this.normalize_token(last_token);
            tokens.push(last_token);
        } while (last_token.type != TokenType.TOK_EOL);
        return tokens;
    }
}
;
class Parser {
    constructor(toks) {
        this.tokens = [];
        this.count = 0;
        this.prefix_table = new Map();
        this.infix_table = new Map();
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
        var _a;
        return (_a = this.tokens[this.count]) !== null && _a !== void 0 ? _a : { type: TokenType.TOK_EOL, literal: EOL_CHAR };
    }
    advance() {
        var _a;
        return (_a = this.tokens[this.count++]) !== null && _a !== void 0 ? _a : { type: TokenType.TOK_EOL, literal: EOL_CHAR };
    }
    get_precedence(type) {
        const infix = this.infix_table.get(type);
        return infix ? infix.precedence : 0;
    }
    parse(precedence = 0) {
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
}
;
function ast_node_type(ast) {
    if (ast instanceof VariableNode)
        return ASTNodeType.VARIABLE;
    if (ast instanceof ConstantNode)
        return ASTNodeType.CONSTANT;
    if (ast instanceof UnaryOpNode)
        return ASTNodeType.UNARY_OP;
    if (ast instanceof BinaryOpNode)
        return ASTNodeType.BINARY_OP;
    return ASTNodeType.ILLEGAL;
}
function simplify_binary_expr(ast) {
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
function default_literal(tok) {
    return NormalizedTokenLiterals[tok]["text"];
}
function simplify_and_expr(ast) {
    const node_types = [ast_node_type(ast.left), ast_node_type(ast.right)];
    // Left and right are both constants. e.g. ( true and false ) = ( false )
    if (node_types[0] === node_types[1] && is_constant_node(ast.left)) {
        if (ast.left.tok.type === TokenType.TOK_TRUE &&
            ast.right.tok.type === TokenType.TOK_TRUE) {
            return ConstantNode.create(TokenType.TOK_TRUE);
        }
        else {
            return ConstantNode.create(TokenType.TOK_FALSE);
        }
    }
    // Left and right are both the same variable. e.g. ( A and A ) = ( A )
    if (node_types[0] === node_types[1] &&
        is_variable_node(ast.left) &&
        ast.left.tok.literal === ast.right.tok.literal) {
        return new VariableNode(ast.left.tok);
    }
    // One is a constant, one is a variable. e.g. ( A and TRUE ) = ( A )
    if (node_types.includes(ASTNodeType.CONSTANT) &&
        node_types.includes(ASTNodeType.VARIABLE)) {
        let const_node = (node_types[0] === ASTNodeType.CONSTANT ? ast.left : ast.right);
        let var_node = (node_types[0] === ASTNodeType.VARIABLE ? ast.left : ast.right);
        if (const_node.tok.type === TokenType.TOK_TRUE) {
            return new VariableNode(var_node.tok);
        }
        else {
            return ConstantNode.create(TokenType.TOK_FALSE);
        }
    }
    return ast;
}
function simplify_or_expr(ast) {
    const node_types = [ast_node_type(ast.left), ast_node_type(ast.right)];
    // Left and right are both constants. e.g. ( true or false ) = ( true )
    if (node_types[0] === node_types[1] && is_constant_node(ast.left)) {
        if (ast.left.tok.type === TokenType.TOK_TRUE ||
            ast.right.tok.type === TokenType.TOK_TRUE) {
            return ConstantNode.create(TokenType.TOK_TRUE);
        }
        else {
            return ConstantNode.create(TokenType.TOK_FALSE);
        }
    }
    // Left and right are both the same variable. e.g. ( A or A ) = ( A )
    if (node_types[0] === node_types[1] &&
        is_variable_node(ast.left) &&
        ast.left.tok.literal === ast.right.tok.literal) {
        return new VariableNode(ast.left.tok);
    }
    // One is a constant, one is a variable. e.g. ( A or TRUE ) = ( A )
    if (node_types.includes(ASTNodeType.CONSTANT) &&
        node_types.includes(ASTNodeType.VARIABLE)) {
        let const_node = (node_types[0] === ASTNodeType.CONSTANT ? ast.left : ast.right);
        let var_node = (node_types[0] === ASTNodeType.VARIABLE ? ast.left : ast.right);
        if (const_node.tok.type === TokenType.TOK_TRUE) {
            return ConstantNode.create(TokenType.TOK_TRUE);
        }
        else {
            return new VariableNode(var_node.tok);
        }
    }
    return ast;
}
function get_ast_var_names(ast, result = new Set()) {
    if (ast instanceof VariableNode) {
        result.add(ast.tok.literal);
    }
    else if (ast instanceof UnaryOpNode) {
        get_ast_var_names(ast.right, result);
    }
    else if (ast instanceof BinaryOpNode) {
        get_ast_var_names(ast.left, result);
        get_ast_var_names(ast.right, result);
    }
    else if (ast instanceof ConstantNode) {
        return Array.from(result);
    }
    else {
        throw new Error(`Unknown AST node type: ${ast}`);
    }
    return Array.from(result);
}
function xor(a, b) {
    return (a || b) && !(a || b);
}
function iff(a, b) {
    return a == b;
}
function implies(a, b) {
    return !a || b;
}
function ast_to_string(ast, result = "") {
    var _a;
    if (ast instanceof VariableNode || ast instanceof ConstantNode) {
        result += ((_a = ast.tok.literal) !== null && _a !== void 0 ? _a : "undef_var");
    }
    if (ast instanceof UnaryOpNode) {
        result = `${ast.operator}(${ast_to_string(ast.right, result)})`;
    }
    if (ast instanceof BinaryOpNode) {
        result = `(${ast_to_string(ast.left)} ${ast.operator} ${ast_to_string(ast.right)})`;
    }
    return result;
}
function get_all_intermediates(ast, include_vars = false, include_final = true, result = new Map()) {
    if (ast instanceof ConstantNode) {
        return result;
    }
    if (ast instanceof VariableNode && !include_vars) {
        return result;
    }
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
function evaluate_ast(ast, variables) {
    var _a;
    if (ast instanceof VariableNode) {
        return (_a = variables[ast.tok.literal]) !== null && _a !== void 0 ? _a : false;
    }
    if (ast instanceof ConstantNode) {
        return ast.tok.type == TokenType.TOK_TRUE ? true : false;
    }
    if (ast instanceof UnaryOpNode) {
        let f = (right) => false;
        switch (ast.operator) {
            case "!":
                f = (right) => !right;
                break;
            default:
                throw new Error(`Failed to evaulate AST. Operator ${ast.operator} has undefined behaviour.`);
        }
        return f(evaluate_ast(ast.right, variables));
    }
    if (ast instanceof BinaryOpNode) {
        let f = (left, right) => false;
        switch (ast.operator) {
            case "&":
                f = (left, right) => left && right;
                break;
            case "|":
                f = (left, right) => left || right;
                break;
            case "^":
                f = (left, right) => xor(left, right);
                break;
            case "=>":
                f = (left, right) => implies(left, right);
                break;
            case "<=>":
                f = (left, right) => iff(left, right);
                break;
        }
        return f(evaluate_ast(ast.left, variables), evaluate_ast(ast.right, variables));
    }
    throw new Error(`Unknown AST node type: ${ast}`);
}
function boolean_to_string(bool) {
    return bool ? "T" : "F";
}
function escape_RegExp(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
function expression_to_output_format(str, output, input = "text") {
    for (const e in NormalizedTokenLiterals) {
        if (NormalizedTokenLiterals[e][input] == null)
            continue;
        if (NormalizedTokenLiterals[e][output] == null)
            continue;
        str = str.replace(RegExp(escape_RegExp(NormalizedTokenLiterals[e][input]), "gi"), NormalizedTokenLiterals[e][output]);
    }
    return str;
}
const fmt_options = ["table", "text", "csv", "md", "typst", "latex"];
class TruthTable {
    constructor(results) {
        this.results = results;
    }
    ;
    print(format = "text") {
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
    get_tabular_data(output = "text") {
        const data = this.results.map(e => {
            let vars = {};
            for (const v in e.vars) {
                vars[expression_to_output_format(v, output)] = boolean_to_string(e.vars[v]);
            }
            let interms = {};
            for (const interm of e.intermediates) {
                interms[expression_to_output_format(interm[0], output)] = boolean_to_string(interm[1]);
            }
            let res = {
                [expression_to_output_format(e.result.str, output)]: boolean_to_string(e.result.val)
            };
            return Object.assign(Object.assign(Object.assign({}, vars), interms), res);
        });
        return data;
    }
    print_table() {
        console.table(this.get_tabular_data("table"));
    }
    print_text() {
        const data = this.get_tabular_data("text");
        const ts = new Transform({ transform(chunk, enc, cb) { cb(null, chunk); } });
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
    print_latex() {
        const data = this.get_tabular_data("latex");
        const column_count = Object.keys(data[0]).length;
        const column_data = "|" + "c|".repeat(column_count);
        const escape = (text) => text.replace(/&/g, '\\&');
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
    print_typst() {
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
            ...(intermediate_count > 0 ?
                [
                    "table.vline()",
                    ...headers
                ] : [...headers]),
        ].map((s, i) => (i == variable_count ||
            (i == intermediate_count + variable_count + 1 && intermediate_count > 0)) ? s : `$ ${s} $`).join(", ") + ",\n";
        result += `  table.hline(),\n`;
        for (const row of data) {
            result += "  " + Object.values(row).map(s => `$ ${s} $`).join(", ") + ",\n";
        }
        result += ")";
        console.log(result);
    }
    print_md() {
        throw new Error("Method not implemented.");
    }
    print_csv() {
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
        console.log(result);
    }
}
class TruthTableGenerator {
    constructor() {
        this.variables = {};
    }
    generate(arg, intermediates = true) {
        // Make sure theres an AST to use
        let ast;
        if (Array.isArray(arg)) {
            ast = new Parser(arg).parse();
        }
        else if (typeof arg === "string") {
            const toks = new Lexer().lex(arg);
            ast = new Parser(toks).parse();
        }
        else {
            ast = arg;
        }
        let var_names = get_ast_var_names(ast);
        for (const name of var_names) {
            this.variables[name] = false;
        }
        const interm_keys = reverse_map(get_all_intermediates(ast, false, false));
        const N = var_names.length;
        const rows = 1 << N;
        let results = [];
        for (let mask = 0; mask < rows; mask++) {
            let i = 0;
            for (const v of var_names) {
                // Counting in binary with a twist :)
                this.variables[v] = !((mask >> (N - 1 - (i++))) & 1);
            }
            let interms = new Map();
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
    generate_truth_table: (str) => {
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
if (!fmt_options.includes((fmt !== null && fmt !== void 0 ? fmt : "text"))) {
    console.log(`Output format: "${fmt}" not recognized.`);
    console.log(`Please select one of ${fmt_options.join(", ")}`);
    process.exit(1);
}
const lexer = new Lexer();
const toks = lexer.lex(str);
const ast = new Parser(toks).parse();
const tt_gen = new TruthTableGenerator();
const table = tt_gen.generate(ast, true);
table.print((fmt !== null && fmt !== void 0 ? fmt : "text"));
