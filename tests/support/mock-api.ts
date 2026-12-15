import { once } from 'node:events';
import { createServer } from 'node:http';
import { setTimeout as delay } from 'node:timers/promises';
import type {
  CreateMessageMutationVariables,
  CreatePollMutationVariables,
  DeleteMessageMutationVariables,
  GetChatDataQueryVariables,
  GetMessagesQueryVariables,
  GetPollQueryVariables,
  GetUserByIdQueryVariables,
  UpdateMessageMutationVariables,
} from '../../app/graphql/operations';
import {
  grants,
  makeMessage,
  makePoll,
  owner,
  type TestMessage,
} from './chat-data';

interface VariablesByOperation {
  CreateMessage: CreateMessageMutationVariables;
  CreatePoll: CreatePollMutationVariables;
  DeleteMessage: DeleteMessageMutationVariables;
  GetChatData: GetChatDataQueryVariables;
  GetMessages: GetMessagesQueryVariables;
  GetPoll: GetPollQueryVariables;
  GetUserById: GetUserByIdQueryVariables;
  UpdateMessage: UpdateMessageMutationVariables;
}

type OperationWithoutVariables = 'OnlineUpdated' | 'MessageUpdated' | 'MessageDeleted' | 'UserUpdated'
  | 'GetGrants' | 'SignIn' | 'GetCurrentUser' | 'ConfirmEmail' | 'SearchUsers' | 'GetOnline' | 'GetActivePolls' | 'GetVersion';

type GraphQLRequest = {
  [Name in keyof VariablesByOperation]: { operationName: Name; variables: VariablesByOperation[Name] };
}[keyof VariablesByOperation] | { operationName: OperationWithoutVariables };

export interface Scenario {
  messages: TestMessage[];
  historyRequests: GetMessagesQueryVariables[];
  operations: string[];
  failOlder: boolean;
  historyDelay: number;
  pendingPolls: number;
  pollDelay: number;
  rejectMessage: boolean;
  rejectSession: boolean;
  rejectEdit: boolean;
  emailConfirmed: boolean;
  confirmationOwnerId: number;
  userRole: 'MODERATOR' | 'USER';
  createdPoll?: CreatePollMutationVariables;
}

export function createScenario(messages: TestMessage[]): Scenario {
  return {
    messages,
    historyRequests: [],
    operations: [],
    failOlder: false,
    historyDelay: 250,
    pendingPolls: 0,
    pollDelay: 300,
    rejectMessage: false,
    rejectSession: false,
    rejectEdit: false,
    emailConfirmed: true,
    confirmationOwnerId: owner.id,
    userRole: 'MODERATOR',
  };
}

function withStatusError(message: string, statusCode: number, path?: string[]) {
  return {
    errors: [{ message, path, extensions: { exception: { response: { statusCode, message } } } }],
  };
}

function userProfile(user: TestMessage['owner'], role: string, isEmailConfirmed = true) {
  return {
    ...user,
    email: 'test@example.com',
    emailConfirmed: isEmailConfirmed,
    createdAt: makeMessage(1).createdAt,
    wasOnlineAt: makeMessage(1).createdAt,
    roles: [{ id: 1, name: role }],
  };
}

function createMessage(scenario: Scenario, variables: CreateMessageMutationVariables) {
  if (scenario.rejectMessage) return withStatusError('Message rejected', 400);
  const message = {
    ...makeMessage((scenario.messages.at(-1)?.id ?? 0) + 1),
    content: variables.content ?? '',
    randomId: variables.randomId ?? null,
  };
  if (variables.content === '<p>/dice d6</p>') {
    message.type = 7;
    message.content = '1d6 → 4';
  } else if (variables.content === '<p>/showhelp roll</p>') {
    message.type = 8;
    message.content = '**Examples**\n`/roll d6` — roll a die';
  }
  scenario.messages.push(message);
  return { data: { createMessage: { id: message.id } } };
}

async function getHistory(scenario: Scenario, variables: GetMessagesQueryVariables) {
  const {
    poll, reverse, lastId, fromDateTime, count,
  } = variables;
  scenario.historyRequests.push(variables);
  if (poll) scenario.pendingPolls++;
  await delay(poll ? scenario.pollDelay : (lastId ? scenario.historyDelay : 250));
  if (poll) scenario.pendingPolls--;

  if (!poll && reverse && lastId && scenario.failOlder) {
    scenario.failOlder = false;
    return { errors: [{ message: 'History is temporarily unavailable' }] };
  }
  const eligible = scenario.messages.filter((message) => {
    if (lastId) return reverse ? message.id < lastId : message.id > lastId;
    if (!fromDateTime) return true;
    const created = Date.parse(message.createdAt);
    const cutoff = Date.parse(fromDateTime);
    return reverse ? created <= cutoff : created >= cutoff;
  });
  const page = reverse || (!lastId && !fromDateTime)
    ? eligible.slice(-(count ?? 100))
    : eligible.slice(0, count ?? 100);
  return { data: { getMessages: page.toReversed() } };
}

function getChatData(scenario: Scenario, variables: GetChatDataQueryVariables, role: string | undefined) {
  const cutoff = variables.fromDateTime;
  const visible = scenario.messages.filter(({ createdAt, deletedAt }) =>
    (!cutoff || Date.parse(createdAt) <= Date.parse(cutoff)) && (!deletedAt || role === 'MODERATOR'));
  return { messages: visible.slice(-100).toReversed(), lastMessages: [{ id: scenario.messages.at(-1)?.id ?? 0 }] };
}

function resolveOperation(
  scenario: Scenario,
  request: GraphQLRequest,
  role: string | undefined,
  token: string | undefined,
) {
  switch (request.operationName) {
    case 'GetGrants': {
      return { data: { getGrants: grants } };
    }
    case 'SignIn': {
      return { data: { signIn: { ownerId: owner.id, value: 'test-token' } } };
    }
    case 'GetCurrentUser': {
      if (token === 'Bearer expired-token') return withStatusError('Expired session', 401, ['getCurrentUser']);
      return { data: { getCurrentUser: userProfile(owner, role ?? 'USER', scenario.emailConfirmed), getGrants: grants } };
    }
    case 'ConfirmEmail': {
      if (scenario.confirmationOwnerId === owner.id) scenario.emailConfirmed = true;
      return { data: { confirmEmail: { id: 1, ownerId: scenario.confirmationOwnerId } } };
    }
    case 'GetUserById': {
      const { id } = request.variables;
      const user = { ...owner, id, username: id === owner.id ? owner.username : `User${id}` };
      return { data: { getUserById: userProfile(user, 'USER') } };
    }
    case 'UpdateMessage': {
      if (scenario.rejectEdit) return withStatusError('Edit rejected', 400);
      const message = scenario.messages.find(({ id }) => id === request.variables.messageId);
      if (!message) return withStatusError('Message not found', 404);
      message.content = request.variables.content;
      message.updatedAt = new Date().toISOString();
      return { data: { updateMessage: message } };
    }
    case 'DeleteMessage': {
      const message = scenario.messages.find(({ id }) => id === request.variables.messageId);
      if (!message) return withStatusError('Message not found', 404);
      message.deletedAt = new Date().toISOString();
      return { data: { deleteMessage: message } };
    }
    case 'SearchUsers': {
      return { data: { searchUsers: [owner] } };
    }
    case 'GetOnline': {
      return { data: { getOnline: [userProfile(owner, 'USER')] } };
    }
    case 'GetActivePolls': { return {
      data: { getActivePolls: scenario.messages.filter(({ poll, deletedAt }) => poll && !poll.isClosed && !deletedAt) },
    };
    }
    case 'GetPoll': { return {
      data: { getPoll: scenario.messages.find(({ id }) => id === request.variables.messageId)?.poll ?? null },
    };
    }
    case 'CreatePoll': {
      const { options, question, isAnonymous, allowMultiple, allowChangeVote, endsAt } = request.variables;
      scenario.createdPoll = request.variables;
      const pollMessage = makePoll((scenario.messages.at(-1)?.id ?? 0) + 1);
      const labels = typeof options === 'string' ? [options] : options;
      return {
        data: {
          createPoll: {
            ...pollMessage,
            poll: {
              ...pollMessage.poll,
              question,
              isAnonymous: isAnonymous ?? false,
              allowMultiple: allowMultiple ?? false,
              allowChangeVote: allowChangeVote ?? false,
              endsAt: endsAt ?? null,
              options: labels.map((label, index) => ({ id: index + 1, label, votes: 0 })),
            },
          },
        },
      };
    }
    case 'CreateMessage': {
      return createMessage(scenario, request.variables);
    }
    case 'GetVersion': {
      return { data: { version: 'test' } };
    }
    case 'GetChatData': {
      return { data: getChatData(scenario, request.variables, role) };
    }
    case 'GetMessages': {
      return getHistory(scenario, request.variables);
    }
    case 'OnlineUpdated': {
      return { data: { onlineUpdated: null } };
    }
    case 'MessageUpdated': {
      return { data: { messageUpdated: null } };
    }
    case 'MessageDeleted': {
      return { data: { messageDeleted: null } };
    }
    case 'UserUpdated': {
      return { data: { userUpdated: null } };
    }
    default: {
      return { data: {} };
    }
  }
}

export async function startMockApi(getScenario: () => Scenario) {
  const server = createServer(async (request, response) => {
    // Capture the scenario at request arrival so late responses mutate only their own test.
    const scenario = getScenario();
    const headers = {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    };

    if (request.method === 'OPTIONS') {
      response.writeHead(204, headers).end();
      return;
    }

    try {
      let body = '';
      for await (const chunk of request) body += String(chunk);
      const operation = { variables: {}, ...JSON.parse(body) } as GraphQLRequest;
      const token = request.headers.authorization;
      scenario.operations.push(operation.operationName);

      if (operation.operationName === 'GetCurrentUser' && (scenario.rejectSession || token === 'Bearer unavailable-token')) {
        response.writeHead(503, headers).end(JSON.stringify({ error: 'Session backend unavailable' }));
        return;
      }

      const role = token === 'Bearer moderator-token' ? 'MODERATOR' : token && scenario.userRole;
      const result = await resolveOperation(scenario, operation, role, token);
      response.writeHead(200, headers).end(JSON.stringify(result));
    } catch (error) {
      response.writeHead(500, headers).end(JSON.stringify({ errors: [{ message: String(error) }] }));
    }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Mock API did not bind to a TCP port');

  return {
    endpoint: `http://127.0.0.1:${address.port}/graphql`,
    async close() {
      server.close();
      server.closeAllConnections();
      await once(server, 'close');
    },
  };
}
