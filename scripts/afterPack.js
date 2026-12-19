const path = require('node:path');
const rceditMod = require('rcedit');
const rcedit = rceditMod.rcedit || rceditMod.default || rceditMod;

exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== 'win32') return;
  const exePath = path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.exe`);
  const iconPath = path.join(context.packager.projectDir, 'assets', 'icon.ico');
  console.log('Embedding CleanPC icon into:', exePath);
  await rcedit(exePath, {
    icon: iconPath,
    'version-string': {
      ProductName: 'CleanPC App',
      CompanyName: 'ARRJS – BharatUtility',
      FileDescription: 'CleanPC App – BharatUtility by ARRJS | Clean Smarter. Run Better.',
    },
  });
};
