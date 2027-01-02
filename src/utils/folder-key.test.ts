import { folderKey, sameFolder } from './folder-key';

describe('folderKey', () => {
  it('matches the two spellings Windows gives one folder', () => {
    expect(folderKey('C:\\Users\\eda\\code\\app')).toBe('c:/users/eda/code/app');
    expect(sameFolder('C:\\Users\\eda\\code\\app', 'c:/Users/eda/code/app/')).toBe(true);
    expect(sameFolder('\\\\server\\share\\x', '//server/share/x')).toBe(true);
  });

  it('keeps a root and the case of a Mac or Linux path', () => {
    expect(folderKey('C:\\')).toBe('c:/');
    expect(folderKey('/')).toBe('/');
    expect(folderKey('/Users/eda/App/')).toBe('/Users/eda/App');
    expect(sameFolder('/Users/eda/App', '/users/eda/app')).toBe(false);
  });

  it('treats no folder as no folder', () => {
    expect(sameFolder(null, undefined)).toBe(true);
    expect(sameFolder('/x', null)).toBe(false);
    expect(sameFolder(null, '/x')).toBe(false);
  });
});
