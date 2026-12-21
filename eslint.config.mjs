import { defineConfig } from "eslint/config";
import globals from "globals";
import js from "@eslint/js";
import stylistic from "@stylistic/eslint-plugin";
import jestPlugin from "eslint-plugin-jest";

export default defineConfig([
	{
		files: ["**/*.js", "**/*.mjs"],
		languageOptions: {
			ecmaVersion: "latest",
			globals: {
				...globals.browser,
				Log: "readonly",
				Module: "readonly",
			},
		},
		plugins: {
			"js": js,
			"@stylistic": stylistic,
		},
		extends: ["js/recommended"],
		rules: {
			"@stylistic/brace-style": ["error", "1tbs", { allowSingleLine: true }],
			"@stylistic/eol-last": "error",
			"@stylistic/indent": ["error", "tab", { SwitchCase: 1 }],
			"@stylistic/no-trailing-spaces": "error",
			"@stylistic/quotes": ["error", "double"],
			"@stylistic/semi": ["error", "always"],
		},
	},
	{
		files: ["test/**/*.js"],
		languageOptions: {
			sourceType: "commonjs",
			globals: { ...globals.node, ...globals.jest },
		},
		plugins: { jest: jestPlugin },
		rules: {
			"jest/no-disabled-tests": "warn",
			"jest/no-focused-tests": "error",
			"jest/no-identical-title": "error",
			"jest/prefer-to-have-length": "warn",
			"jest/valid-expect": "error",
		},
	},
]);
