import { keptThreadSkills, ownerSkillMode, readThreadSkills, setOwnerSkillMode, setSkillAdded, setSkillOn, setSuggest, skillsLabel, threadSkillsCount, threadSkillsKey } from './thread-skills-model';

describe('a thread’s skills choice', () => {
  it('is null when it changes nothing', () => {
    expect(keptThreadSkills({ off: [], add: [], suggest: true })).toBeNull();
    expect(keptThreadSkills({ off: ['a', 'a', ' '] })).toEqual({ off: ['a'] });
    expect(readThreadSkills('nonsense')).toBeNull();
    expect(readThreadSkills({ add: ['s1'] })).toEqual({ add: ['s1'] });
  });

  it('switches Ensemble’s skills off by name and the owner’s three ways', () => {
    let choice = setSkillOn(null, 'diagrams', false);
    expect(choice).toEqual({ off: ['diagrams'] });
    choice = setOwnerSkillMode(choice, 'sk1', 'always');
    expect(ownerSkillMode(choice, 'sk1')).toBe('always');
    choice = setOwnerSkillMode(choice, 'sk1', 'never');
    expect(choice).toEqual({ off: ['diagrams', 'sk1'] });
    choice = setOwnerSkillMode(choice, 'sk1', 'suggest');
    expect(ownerSkillMode(choice, 'sk1')).toBe('suggest');
    expect(setSkillAdded(setSkillOn(null, 'sk2', false), 'sk2', true)).toEqual({ add: ['sk2'] });
  });

  it('says what it changes', () => {
    expect(skillsLabel(null)).toBe('As Ensemble picks them');
    const choice = setSuggest({ off: ['a'], add: ['b', 'c'] }, false);
    expect(skillsLabel(choice)).toBe('2 added, 1 off, no suggestions');
    expect(threadSkillsCount(choice)).toBe(4);
    expect(setSuggest(choice, true)).toEqual({ off: ['a'], add: ['b', 'c'] });
    expect(threadSkillsKey({ add: ['c', 'b'] })).toBe(threadSkillsKey({ add: ['b', 'c'] }));
    expect(threadSkillsKey(null)).toBeNull();
  });
});
