import Anthropic from '@anthropic-ai/sdk';

const anthropic = new Anthropic();

function buildSystemPrompt(profile) {
  const { style, preferences } = profile;

  let systemPrompt = `You are an AI assistant helping generate Twitter/X reply suggestions for a content creator.

PROFILE: ${profile.name}
${profile.twitterHandle ? `Twitter Handle: @${profile.twitterHandle}` : ''}

WRITING STYLE:
- Tone: ${style.tone}
- Personality: ${style.personality}
- Emoji usage: ${style.emojiUsage}

CONTENT PREFERENCES:
- Min reply length: ${preferences.minReplyLength} characters
- Max reply length: ${preferences.maxReplyLength} characters
- Include hashtags: ${preferences.includeHashtags ? 'Yes, when relevant' : 'No'}
- Include mentions: ${preferences.includeMentions ? 'Yes, when appropriate' : 'Avoid'}`;

  if (style.topics && style.topics.length > 0) {
    systemPrompt += `\n\nTOPICS OF EXPERTISE: ${style.topics.join(', ')}`;
  }

  if (style.avoidTopics && style.avoidTopics.length > 0) {
    systemPrompt += `\n\nTOPICS TO AVOID: ${style.avoidTopics.join(', ')}`;
  }

  if (style.exampleTweets && style.exampleTweets.length > 0) {
    systemPrompt += `\n\nEXAMPLE TWEETS FROM THIS CREATOR (for style reference):`;
    style.exampleTweets.forEach((tweet, i) => {
      systemPrompt += `\n${i + 1}. "${tweet}"`;
    });
  }

  if (style.exampleReplies && style.exampleReplies.length > 0) {
    systemPrompt += `\n\nEXAMPLE REPLIES FROM THIS CREATOR (for style reference):`;
    style.exampleReplies.forEach((reply, i) => {
      systemPrompt += `\n${i + 1}. "${reply}"`;
    });
  }

  systemPrompt += `

INSTRUCTIONS:
- Generate reply suggestions that match this creator's voice and style
- Keep replies within the character limits
- Make replies engaging and conversation-worthy
- Be authentic - avoid generic or robotic responses
- Each suggestion should be distinct in approach
- Consider the context and sentiment of the original tweet
- The creator will manually review and post these, so focus on quality

OUTPUT FORMAT:
Return exactly the number of suggestions requested as a JSON array of objects:
[
  {"reply": "the reply text", "approach": "brief description of the approach taken"},
  ...
]

Only output valid JSON, no additional text.`;

  return systemPrompt;
}

export async function generateReplySuggestions(tweet, profile, count = 3) {
  const systemPrompt = buildSystemPrompt(profile);

  const userPrompt = `Generate ${count} reply suggestions for this tweet:

TWEET AUTHOR: @${tweet.author || 'unknown'}
TWEET CONTENT: "${tweet.content}"
${tweet.context ? `ADDITIONAL CONTEXT: ${tweet.context}` : ''}

Generate ${count} distinct reply suggestions that match the profile's style. Return as JSON array.`;

  try {
    const response = await anthropic.messages.create({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 1024,
      system: systemPrompt,
      messages: [
        { role: 'user', content: userPrompt }
      ]
    });

    const content = response.content[0].text;

    // Parse JSON response
    const suggestions = JSON.parse(content);

    return {
      success: true,
      suggestions: suggestions.map((s, index) => ({
        id: `${Date.now()}-${index}`,
        reply: s.reply,
        approach: s.approach,
        characterCount: s.reply.length,
        generatedAt: new Date().toISOString()
      })),
      tokensUsed: {
        input: response.usage.input_tokens,
        output: response.usage.output_tokens
      }
    };
  } catch (err) {
    console.error('AI generation error:', err);

    // Handle JSON parse errors
    if (err instanceof SyntaxError) {
      return {
        success: false,
        error: 'Failed to parse AI response',
        suggestions: []
      };
    }

    return {
      success: false,
      error: err.message || 'AI generation failed',
      suggestions: []
    };
  }
}

export async function regenerateSuggestion(tweet, profile, previousSuggestions, feedback) {
  const systemPrompt = buildSystemPrompt(profile);

  const userPrompt = `Generate 1 new reply suggestion for this tweet, different from previous attempts:

TWEET AUTHOR: @${tweet.author || 'unknown'}
TWEET CONTENT: "${tweet.content}"

PREVIOUS SUGGESTIONS (avoid similar approaches):
${previousSuggestions.map((s, i) => `${i + 1}. "${s.reply}"`).join('\n')}

${feedback ? `USER FEEDBACK: ${feedback}` : ''}

Generate 1 new, distinct reply suggestion. Return as JSON array with single item.`;

  try {
    const response = await anthropic.messages.create({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 512,
      system: systemPrompt,
      messages: [
        { role: 'user', content: userPrompt }
      ]
    });

    const content = response.content[0].text;
    const suggestions = JSON.parse(content);

    return {
      success: true,
      suggestion: {
        id: `${Date.now()}-regen`,
        reply: suggestions[0].reply,
        approach: suggestions[0].approach,
        characterCount: suggestions[0].reply.length,
        generatedAt: new Date().toISOString()
      },
      tokensUsed: {
        input: response.usage.input_tokens,
        output: response.usage.output_tokens
      }
    };
  } catch (err) {
    console.error('Regeneration error:', err);
    return {
      success: false,
      error: err.message || 'Regeneration failed'
    };
  }
}

export async function improveReply(originalReply, instructions, profile) {
  const systemPrompt = buildSystemPrompt(profile);

  const userPrompt = `Improve this reply based on the user's instructions:

ORIGINAL REPLY: "${originalReply}"

USER INSTRUCTIONS: ${instructions}

Keep the improved reply within ${profile.preferences.maxReplyLength} characters and maintain the profile's style.

Return as JSON: {"reply": "improved reply text", "changes": "brief description of changes made"}`;

  try {
    const response = await anthropic.messages.create({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 512,
      system: systemPrompt,
      messages: [
        { role: 'user', content: userPrompt }
      ]
    });

    const content = response.content[0].text;
    const result = JSON.parse(content);

    return {
      success: true,
      improved: {
        reply: result.reply,
        changes: result.changes,
        characterCount: result.reply.length,
        improvedAt: new Date().toISOString()
      }
    };
  } catch (err) {
    console.error('Improvement error:', err);
    return {
      success: false,
      error: err.message || 'Improvement failed'
    };
  }
}
