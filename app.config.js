// app.json is the app's config, and the one every audit reads. This file only adds what comes from
// the build's EAS environment: google-services.json for Android push, and the invite links' claim
// on the server's host (plugins/build-environment.js says what and why).
const { withBuildEnvironment } = require('./plugins/build-environment');

module.exports = ({ config }) => withBuildEnvironment(config, process.env);
