const upstream = require('@expo/metro-config/babel-transformer');

/** Markdown из CHANGELOG.md и GUIDE.md попадает в приложение как строка. */
module.exports.transform = async function transform(props) {
  if (props.filename.endsWith('.md')) {
    return upstream.transform({
      ...props,
      src: `export default ${JSON.stringify(props.src)};`,
    });
  }
  return upstream.transform(props);
};
