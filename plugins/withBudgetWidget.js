const { withAndroidManifest, withDangerousMod } = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

const PACKAGE_NAME = 'com.anonymous.financeappnative';
const PACKAGE_PATH = 'com/anonymous/financeappnative';
const TEMPLATE_ROOT = path.join(__dirname, 'templates', 'budget-widget');

const readTemplate = (relativePath) =>
  fs.readFileSync(path.join(TEMPLATE_ROOT, relativePath), 'utf8');

const template = (name) => fs.readFileSync(path.join(__dirname, 'templates', name), 'utf8');
const SHARED_PREFS_MODULE_KT = template('SharedPreferencesModule.kt');
const SHARED_PREFS_PACKAGE_KT = template('SharedPreferencesPackage.kt');

function withBudgetWidget(config) {
  config = withDangerousMod(config, [
    'android',
    async (config) => {
      const projectRoot = config.modRequest.projectRoot;
      const androidRoot = path.join(projectRoot, 'android', 'app', 'src', 'main');
      const resRoot = path.join(androidRoot, 'res');
      const javaRoot = path.join(androidRoot, 'java', ...PACKAGE_PATH.split('/'));
      const valuesRoot = path.join(resRoot, 'values');

      [
        path.join(resRoot, 'layout'),
        path.join(resRoot, 'drawable'),
        path.join(resRoot, 'xml'),
        javaRoot,
        valuesRoot,
      ].forEach((dir) => fs.mkdirSync(dir, { recursive: true }));

      const writeRes = (subdir, fileName, relativeTemplate) => {
        fs.writeFileSync(
          path.join(resRoot, subdir, fileName),
          readTemplate(relativeTemplate),
        );
      };

      writeRes('layout', 'widget_budget_small.xml', 'layout/widget_budget_small.xml');
      writeRes('layout', 'widget_budget_large.xml', 'layout/widget_budget_large.xml');
      writeRes('drawable', 'widget_bg.xml', 'drawable/widget_bg.xml');
      writeRes('drawable', 'widget_bg_red.xml', 'drawable/widget_bg_red.xml');
      writeRes('drawable', 'widget_inner_bg.xml', 'drawable/widget_inner_bg.xml');
      writeRes('drawable', 'widget_progress.xml', 'drawable/widget_progress.xml');
      writeRes('drawable', 'widget_progress_red.xml', 'drawable/widget_progress_red.xml');
      writeRes('drawable', 'ic_schedule.xml', 'drawable/ic_schedule.xml');
      writeRes('drawable', 'ic_wallet.xml', 'drawable/ic_wallet.xml');
      writeRes('xml', 'widget_budget_small_info.xml', 'xml/widget_budget_small_info.xml');
      writeRes('xml', 'widget_budget_large_info.xml', 'xml/widget_budget_large_info.xml');

      const providerKt = readTemplate('kotlin/BudgetWidgetProvider.kt')
        .replaceAll('{{PACKAGE_NAME}}', PACKAGE_NAME);
      fs.writeFileSync(path.join(javaRoot, 'BudgetWidgetProvider.kt'), providerKt);
      fs.writeFileSync(path.join(javaRoot, 'SharedPreferencesModule.kt'), SHARED_PREFS_MODULE_KT);
      fs.writeFileSync(path.join(javaRoot, 'SharedPreferencesPackage.kt'), SHARED_PREFS_PACKAGE_KT);

      const stringsPath = path.join(valuesRoot, 'strings.xml');
      if (fs.existsSync(stringsPath)) {
        let stringsContent = fs.readFileSync(stringsPath, 'utf-8');
        let needsWrite = false;
        if (!stringsContent.includes('widget_small_desc')) {
          stringsContent = stringsContent.replace('</resources>', '    <string name="widget_small_desc">預算 (4x1 精簡版)</string>\n</resources>');
          needsWrite = true;
        }
        if (!stringsContent.includes('widget_large_desc')) {
          stringsContent = stringsContent.replace('</resources>', '    <string name="widget_large_desc">預算 (4x2 詳細版)</string>\n</resources>');
          needsWrite = true;
        }
        if (needsWrite) fs.writeFileSync(stringsPath, stringsContent);
      } else {
        fs.writeFileSync(
          stringsPath,
          `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <string name="widget_small_desc">預算 (4x1 精簡版)</string>\n    <string name="widget_large_desc">預算 (4x2 詳細版)</string>\n</resources>\n`,
        );
      }

      const mainAppPath = path.join(javaRoot, 'MainApplication.kt');
      if (fs.existsSync(mainAppPath)) {
        let mainApp = fs.readFileSync(mainAppPath, 'utf-8');
        if (!mainApp.includes('SharedPreferencesPackage')) {
          if (!mainApp.includes('import com.facebook.react.ReactPackage')) {
            mainApp = mainApp.replace(
              `package ${PACKAGE_NAME}`,
              `package ${PACKAGE_NAME}\n\nimport com.facebook.react.ReactPackage`,
            );
          }
          mainApp = mainApp.replace(
            /override val packages: List<ReactPackage>\s*\n\s*get\(\) = PackageList\(this\)\.packages/,
            'override val packages: List<ReactPackage>\n            get() = PackageList(this).packages.apply {\n              add(SharedPreferencesPackage())\n            }',
          );
          if (!mainApp.includes('SharedPreferencesPackage')) {
            mainApp = mainApp.replace(
              'PackageList(this).packages',
              'PackageList(this).packages.apply { add(SharedPreferencesPackage()) }',
            );
          }
          fs.writeFileSync(mainAppPath, mainApp);
        }
      }

      return config;
    },
  ]);

  config = withAndroidManifest(config, async (config) => {
    const manifest = config.modResults;
    const app = manifest.manifest.application[0];
    if (!app.receiver) app.receiver = [];

    if (!app.receiver.some((r) => r.$?.['android:name'] === '.BudgetSmallWidgetProvider')) {
      app.receiver.push({
        $: { 'android:name': '.BudgetSmallWidgetProvider', 'android:exported': 'true' },
        'intent-filter': [{ action: [{ $: { 'android:name': 'android.appwidget.action.APPWIDGET_UPDATE' } }] }],
        'meta-data': [{ $: { 'android:name': 'android.appwidget.provider', 'android:resource': '@xml/widget_budget_small_info' } }],
      });
    }

    if (!app.receiver.some((r) => r.$?.['android:name'] === '.BudgetLargeWidgetProvider')) {
      app.receiver.push({
        $: { 'android:name': '.BudgetLargeWidgetProvider', 'android:exported': 'true' },
        'intent-filter': [{ action: [{ $: { 'android:name': 'android.appwidget.action.APPWIDGET_UPDATE' } }] }],
        'meta-data': [{ $: { 'android:name': 'android.appwidget.provider', 'android:resource': '@xml/widget_budget_large_info' } }],
      });
    }

    app.receiver = app.receiver.filter((r) => r.$?.['android:name'] !== '.BudgetWidgetProvider');

    return config;
  });

  return config;
}

module.exports = withBudgetWidget;
