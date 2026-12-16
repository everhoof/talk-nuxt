import type { MessagePartsFragment } from '../../app/graphql/operations';

export const grants = JSON.stringify({
  UNVERIFIED_USER: { message: { 'read:any': ['*'] } },
  USER: {
    message: {
      'read:any': ['*'], 'create:own': ['*'], 'update:own': ['*'], 'delete:own': ['*'],
    },
  },
  MODERATOR: {
    message: {
      'read:any': ['*'], 'update:own': ['*'], 'delete:own': ['*'], 'delete:any': ['*'],
    },
    'deleted-message': { 'read:any': ['*'] },
    poll: { 'update:any': ['*'], 'create:own': ['*'] },
  },
});
export const owner = {
  __typename: 'User' as const, id: 42, username: 'ScrollTester', avatar: null,
};
export type TestMessage = Omit<MessagePartsFragment, 'owner' | 'poll'> & {
  __typename: 'Message';
  owner: typeof owner;
  poll: (NonNullable<MessagePartsFragment['poll']> & { __typename?: 'Poll' }) | null;
};

export const makeMessage = (id: number): TestMessage => {
  const createdAt = new Date(Date.UTC(2026, 9, 16, 23) + id * 60_000).toISOString();
  return {
    id,
    __typename: 'Message',
    randomId: `message-${id}`,
    content: `<p>Message ${id}${id % 7 === 0 ? ' — variable height content'.repeat(12) : ''}</p>`,
    username: null,
    schema: '1',
    json: null,
    type: 2,
    createdAt,
    updatedAt: createdAt,
    deletedAt: null,
    deletedBy: null,
    owner,
    pictures: [],
    poll: null,
  };
};
export const makePoll = (id: number) => ({
  ...makeMessage(id),
  type: 6,
  content: '',
  poll: {
    __typename: 'Poll',
    messageId: id,
    question: '<strong>Formatted</strong> active poll',
    isAnonymous: false,
    allowMultiple: false,
    allowChangeVote: false,
    endsAt: null,
    closedAt: null,
    isClosed: false,
    serverTime: makeMessage(650).createdAt,
    selectedOptionIds: [],
    totalVotes: 2,
    options: [
      { id: 1, label: '<em>First</em> answer', votes: 1 },
      { id: 2, label: 'Second answer', votes: 1 },
    ],
    voters: [],
  },
} satisfies TestMessage);
