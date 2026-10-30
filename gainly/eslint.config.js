const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const perfectionist = require('eslint-plugin-perfectionist');

// Порядок групп = порядок свойств в каждом стиле
const STYLE_GROUPS = [
  ['typography', '^(fontFamily|fontSize|fontWeight|fontStyle|fontVariant|lineHeight|letterSpacing|textAlign|textAlignVertical|textTransform|textDecoration.*|includeFontPadding)$'],
  ['color', '^(color|tintColor|opacity|backgroundColor)$'],
  ['border', '^(border.*|outline.*)$'],
  ['shadow', '^(shadow.*|elevation|boxShadow)$'],
  ['position', '^(position|top|right|bottom|left|start|end|inset.*|zIndex)$'],
  ['flex', '^(display|flex.*|alignItems|alignSelf|alignContent|justifyContent|gap|rowGap|columnGap)$'],
  ['size', '^(width|height|minWidth|maxWidth|minHeight|maxHeight|aspectRatio)$'],
  ['spacing', '^(margin.*|padding.*)$'],
  ['other', '^(overflow|transform|transformOrigin|pointerEvents|backfaceVisibility|resizeMode|objectFit)$'],
];
const STYLE_KEY = STYLE_GROUPS.map(([, pattern]) => pattern).join('|');

module.exports = defineConfig([
  expoConfig,
  { ignores: ['dist/*'] },
  {
    plugins: { perfectionist },
    rules: {
      'perfectionist/sort-objects': [
        'warn',
        {
          // правило срабатывает, только если ВСЕ ключи объекта — свойства стилей
          useConfigurationIf: { allNamesMatchPattern: STYLE_KEY },
          type: 'unsorted', // внутри группы порядок твой, следим только за группами
          groups: STYLE_GROUPS.map(([name]) => name),
          customGroups: STYLE_GROUPS.map(([groupName, elementNamePattern]) => ({
            groupName,
            elementNamePattern,
          })),
        },
        { type: 'unsorted' }, // все остальные объекты не сортируем
      ],
    },
  },
]);