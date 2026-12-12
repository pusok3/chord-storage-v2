import {
  compareVersions,
  extractDriveFolderId,
  parseUpdateManifest,
} from '@/domain/updates/updateManifest';

const SHA = 'a'.repeat(64);

describe('update manifest', () => {
  it('extracts a Drive folder ID from HTTPS folder URLs', () => {
    expect(
      extractDriveFolderId(
        'https://drive.google.com/drive/folders/15uFptXQ7aM-Wa8xwe7pKmeHEqxw35qq3?usp=sharing',
      ),
    ).toBe('15uFptXQ7aM-Wa8xwe7pKmeHEqxw35qq3');
    expect(
      extractDriveFolderId(
        'https://drive.google.com/drive/u/0/folders/15uFptXQ7aM-Wa8xwe7pKmeHEqxw35qq3',
      ),
    ).toBe('15uFptXQ7aM-Wa8xwe7pKmeHEqxw35qq3');
    expect(() => extractDriveFolderId('http://drive.google.com/drive/folders/abc1234567890')).toThrow(
      /HTTPS/,
    );
    expect(() => extractDriveFolderId('https://example.com/drive/folders/abc1234567890')).toThrow(
      /Google Drive/,
    );
  });

  it('validates the required manifest fields and rejects apkUrl', () => {
    const manifest = parseUpdateManifest({
      versionCode: 18,
      versionName: '3.5.0',
      apkFileName: 'app-release.apk',
      sha256: SHA,
      releaseNotes: 'Bug fixes.',
    });
    expect(manifest.versionCode).toBe(18);
    expect(manifest.sha256).toBe(SHA);
    expect(() =>
      parseUpdateManifest({
        versionCode: 18,
        versionName: '3.5.0',
        apkFileName: 'app-release.apk',
        sha256: SHA,
        releaseNotes: 'Bug fixes.',
        apkUrl: 'https://example.com/app.apk',
      }),
    ).toThrow(/unexpected field/);
    expect(() =>
      parseUpdateManifest({
        versionCode: 18,
        versionName: '3.5.0',
        apkFileName: '../app.apk',
        sha256: SHA,
        releaseNotes: '',
      }),
    ).toThrow(/APK file name/);
  });

  it('compares remote and installed version codes', () => {
    const remote = parseUpdateManifest({
      versionCode: 18,
      versionName: '3.5.0',
      apkFileName: 'app-release.apk',
      sha256: SHA,
      releaseNotes: '',
    });
    expect(compareVersions({ versionCode: 17, versionName: '3.4.0' }, remote)).toBe('newer');
    expect(compareVersions({ versionCode: 18, versionName: '3.5.0' }, remote)).toBe('same');
    expect(compareVersions({ versionCode: 19, versionName: '3.6.0' }, remote)).toBe('older');
  });
});
