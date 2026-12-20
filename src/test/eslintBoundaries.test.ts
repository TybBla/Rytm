/// <reference types="node" />
import { ESLint } from 'eslint';
import tseslint from 'typescript-eslint';
import { describe, expect, it } from 'vitest';

// Granice bundla w ESLint (plan 1f, Ruling 19; krawędzie wzorców z 1e). Pliki z `filePath`
// nie muszą istnieć: bez informacji o typach parser nie potrzebuje projektu TS.
const eslint = new ESLint({
  cwd: process.cwd(),
  overrideConfig: [
    tseslint.configs.disableTypeChecked,
    { languageOptions: { parserOptions: { projectService: false, project: null } } },
  ],
});

async function restrictedImports(code: string, filePath: string): Promise<number> {
  const [result] = await eslint.lintText(code, { filePath });
  if (result === undefined) throw new Error(`brak wyniku lintowania dla ${filePath}`);
  // błąd parsera albo plik zignorowany (ostrzeżenie bez `ruleId`) dałby fałszywe zero
  expect(result.messages.filter((m) => m.fatal)).toEqual([]);
  expect(result.messages.filter((m) => m.ruleId === null)).toEqual([]);
  return result.messages.filter((m) => m.ruleId === 'no-restricted-imports').length;
}

const RECHARTS = "import { BarChart } from 'recharts';\nexport const x = BarChart;\n";

describe('granice importów w ESLint', { timeout: 60_000 }, () => {
  it.each([
    ['recharts poza Statystykami', RECHARTS, 'src/screens/TodayScreen.tsx', 1],
    ['recharts w wykresach', RECHARTS, 'src/screens/stats/charts/WeekBarChart.tsx', 0],
    ['recharts w module Statystyk poza wykresami', RECHARTS, 'src/screens/stats/WeekNav.tsx', 1],
    ['recharts w ekranie Statystyk', RECHARTS, 'src/screens/StatsScreen.tsx', 1],
    ['recharts w edytorze notatek', RECHARTS, 'src/screens/notes/editor/Toolbar.tsx', 1],
    [
      'podmoduł recharts poza Statystykami',
      "import { x } from 'recharts/types/util';\nexport const y = x;\n",
      'src/app/format.ts',
      1,
    ],
    [
      'victory-vendor poza Statystykami',
      "import { scaleLinear } from 'victory-vendor/d3-scale';\nexport const y = scaleLinear;\n",
      'src/app/format.ts',
      1,
    ],
    ['d3 poza Statystykami', "import 'd3-scale';\n", 'src/app/format.ts', 1],
    ['recharts w domenie', RECHARTS, 'src/domain/stats.ts', 1],
    [
      'wykres importowany poza Statystykami',
      "import { WeekBarChart } from '@/screens/stats/charts/WeekBarChart';\nexport const y = WeekBarChart;\n",
      'src/screens/TodayScreen.tsx',
      1,
    ],
    [
      'moduł Statystyk importowany poza Statystykami',
      "import { X } from '@/screens/stats/WeekNav';\nexport const y = X;\n",
      'src/screens/TodayScreen.tsx',
      1,
    ],
    [
      'moduł Statystyk względnie poza Statystykami',
      "import { X } from './stats/WeekNav';\nexport const y = X;\n",
      'src/screens/TodayScreen.tsx',
      1,
    ],
    [
      'moduł Statystyk z innego katalogu',
      "import { X } from '../screens/stats/WeekNav';\nexport const y = X;\n",
      'src/app/NavBar.tsx',
      1,
    ],
    [
      'moduł Statystyk w ekranie Statystyk',
      "import { X } from '@/screens/stats/WeekNav';\nexport const y = X;\n",
      'src/screens/StatsScreen.tsx',
      0,
    ],
    [
      'wykres w module Statystyk',
      "import { WeekBarChart } from './charts/WeekBarChart';\nexport const y = WeekBarChart;\n",
      'src/screens/stats/WeekChartSection.tsx',
      0,
    ],
    [
      'TipTap w module Statystyk',
      "import { Editor } from '@tiptap/core';\nexport const y = Editor;\n",
      'src/screens/stats/WeekNav.tsx',
      1,
    ],
    [
      'TipTap w wykresach',
      "import { Editor } from '@tiptap/core';\nexport const y = Editor;\n",
      'src/screens/stats/charts/WeekBarChart.tsx',
      1,
    ],
    [
      'edytor notatek z katalogu ekranów',
      "import { a } from './notes/editor/extensions';\nexport const y = a;\n",
      'src/screens/Foo.tsx',
      1,
    ],
    [
      'edytor notatek z podkatalogu notatek',
      "import { a } from '../editor/extensions';\nexport const y = a;\n",
      'src/screens/notes/sub/Foo.tsx',
      1,
    ],
    [
      'eksport notatek z głębszego podkatalogu',
      "import { a } from '../../export/markdown';\nexport const y = a;\n",
      'src/screens/notes/a/b/Foo.tsx',
      1,
    ],
    [
      'zwykły import bez ograniczeń',
      "import { useState } from 'react';\nexport const y = useState;\n",
      'src/screens/TodayScreen.tsx',
      0,
    ],
  ])('%s', async (_name, code, filePath, expected) => {
    expect(await restrictedImports(code, filePath)).toBe(expected);
  });
});
