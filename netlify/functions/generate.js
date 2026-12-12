// Claude(Anthropic) Messages API 요청을 처리할 서버리스 함수
exports.handler = async function (event, context) {
    // POST 요청만 허용
    if (event.httpMethod !== 'POST') {
        return {
            statusCode: 405,
            body: JSON.stringify({ error: 'Method Not Allowed' })
        };
    }

    // Netlify 환경 변수에서 Anthropic API 키를 가져옴
    const apiKey = process.env.ANTHROPIC_API_KEY;

    if (!apiKey) {
        return {
            statusCode: 500,
            body: JSON.stringify({ error: 'API 키가 서버에 설정되지 않았습니다.' })
        };
    }

    try {
        const { prompt, maxTokens } = JSON.parse(event.body);
        // 평가기준 생성처럼 응답이 긴 요청만 한도를 올려 보낸다(256~4096 사이로 제한, 기본 2048)
        const requested = Number(maxTokens);
        const outputLimit = Number.isFinite(requested) ? Math.min(Math.max(Math.round(requested), 256), 4096) : 2048;

        if (!prompt) {
             return {
                statusCode: 400,
                body: JSON.stringify({ error: '요청 본문에 prompt가 필요합니다.' })
            };
        }

        const response = await fetch('https://api.anthropic.com/v1/messages', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-api-key': apiKey,
                'anthropic-version': '2023-06-01'
            },
            // Opus 4.8은 temperature/top_p/top_k를 받지 않으므로(400) 전달하지 않는다.
            // 어조·문체는 프롬프트로 지시한다. max_tokens는 필수 값.
            body: JSON.stringify({
                model: 'claude-opus-4-8',
                max_tokens: outputLimit,
                messages: [{ role: 'user', content: prompt }]
            })
        });

        if (!response.ok) {
            const errorData = await response.json().catch(() => ({}));
            console.error('Anthropic API Error:', errorData);
            return {
                statusCode: response.status,
                body: JSON.stringify({ error: `Claude API 요청 실패: ${errorData.error?.message || response.statusText}` })
            };
        }

        const data = await response.json();
        // Messages API 응답: content 배열의 text 블록에 결과가 담긴다.
        const resultText = data.content?.find(block => block.type === 'text')?.text;

        return {
            statusCode: 200,
            body: JSON.stringify({ result: resultText })
        };

    } catch (error) {
        console.error('Serverless Function Error:', error);
        return {
            statusCode: 500,
            body: JSON.stringify({ error: '서버 내부 오류가 발생했습니다.' })
        };
    }
};
