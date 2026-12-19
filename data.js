/* =====================================================================
 * 중계초등학교 · 우리 반 디벗 활용 약속 — 콘텐츠 설정 파일 (data.js)
 * ---------------------------------------------------------------------
 * 앞으로 학교명, 설명, 약속, 교표·배지·만화·미션 내용을 바꿀 때는
 * 이 파일만 고치면 모든 화면과 PNG 다짐서에 자동으로 반영됩니다.
 *
 * [경로 규칙]
 * - 그림·음성 경로는 맨 앞에 '/' 없이 상대 경로로 적어 주세요.
 *   예: "assets/emblem.png", "assets/badge-1.png", "assets/voice-1.mp3"
 *
 * [생성형 AI 표시 규칙]
 * - 생성형 AI로 만든 그림·만화·목소리는 isAiGenerated: true 로 두면
 *   화면에서 바로 아래에 작은 회색 글씨로 '생성형 AI로 제작'이 표시됩니다.
 * ===================================================================== */

window.APP_DATA = {
  schoolName: "중계초등학교",
  promiseTitle: "우리 반 디벗 활용 서약",
  startSubtitle: "나쁜 디벗 사용 습관 몬스터를 물리치고 배지 5개를 모아 나만의 서약서를 완성해요!",
  guidelineNotice: "서울특별시교육청 「AI·에듀테크 공교육 도입 및 활용 가이드라인」을 바탕으로 만들었습니다.",
  aiCreditLabel: "생성형 AI로 제작",
  aiBadgeCreditLabel: "배지 그림: 생성형 AI로 제작",
  aiComicCreditLabel: "그림·목소리: 생성형 AI로 제작",

  // 배경 그림: 로블록스 판타지 풍 월드 맵 (생성형 AI로 제작)
  backgroundImage: {
    image: "assets/bg_roblox_fantasy.jpg",
    isAiGenerated: true,
    creditText: "배경 그림: 생성형 AI로 제작"
  },

  // 교표: 사용자가 첨부한 학교 교표 이미지
  emblem: {
    label: "교표",
    image: "assets/emblem.png",
    isAiGenerated: false
  },

  // 최종 서약서 (디벗 활용 서약서) 설정
  certificate: {
    title: "디벗 활용 서약서",
    pledgeText: "나는 중계초등학교 학생으로서 위 15가지 약속을 스스로 지키겠습니다. 약속을 지키지 않고 제대로 활용하지 못하면 디벗을 사용할 수 없다는 것을 알고 따르겠습니다.",
    nameLabel: "이름",
    namePlaceholder: "이름 입력",
    signatureLabel: "서명",
    signatureHint: "마우스나 손가락으로 서명",
    downloadButton: "PNG로 내려받기",
    fileNamePrefix: "중계초등학교_디벗_활용_서약서"
  },

  // 5대 핵심 가치 (맵 순서대로 배치)
  // comic이 빈 배열([])이면 '만화' 단계를 건너뛰고 '설명'부터 시작합니다.
  // mission이 null이면 '미션' 단계를 건너뛰고 '약속'으로 넘어갑니다.
  values: [
    {
      id: "agency",
      order: 1,
      name: "주도성",
      chosungName: "ㅈㄷ성",
      color: "#FF595E",
      textOnColor: "#111111",
      lightBg: "#FFE3E4",
      monsterName: "주도성 몬스터",
      monsterType: "agency",
      mapPos: { x: 15.5, y: 63.5 },
      monster: {
        image: "",
        isAiGenerated: false
      },
      badge: {
        label: "주도성",
        image: "assets/badge_agency.png",
        maskImage: "assets/badge_agency_mask.png",
        isAiGenerated: true
      },
      // 4컷 만화 (소리 켜짐: 음성 끝난 뒤 자동 진행 / 소리 꺼짐: 6초 자동 진행, 생성형 AI로 제작)
      comic: [
        { image: "assets/comic_agency_1.jpg", audio: "assets/voice_agency_1.wav", speaker: "모모", line: "디벗으로 자료를 찾아볼까?", isAiGenerated: true },
        { image: "assets/comic_agency_2.jpg", audio: "assets/voice_agency_2.wav", speaker: "모모", line: "오, 이거 그대로 베껴 쓰면 되겠다!", isAiGenerated: true },
        { image: "assets/comic_agency_3.jpg", audio: "assets/voice_agency_3.wav", speaker: "선생님", line: "책 내용과 같은지 꼭 확인해 볼래?", isAiGenerated: true },
        { image: "assets/comic_agency_4.jpg", audio: "assets/voice_agency_4.wav", speaker: "모모", line: "직접 확인하고 쓰니 믿을 수 있어요!", isAiGenerated: true }
      ],
      description: "기술은 돕는 도구이며, 판단하고 고르는 주인은 나입니다.",
      mission: {
        type: "order",
        kicker: "미션",
        title: "디벗으로 조사할 때 할 일 순서 맞히기",
        situation: "사회 시간, 디벗을 켜서 우리 고장의 옛이야기를 조사하려고 해요.",
        instruction: "디벗을 바르게 사용하기 위해 해야 할 일을 알맞은 순서대로 1번부터 5번까지 차례대로 눌러요.",
        screenTitle: "오늘의 탐구 계획표",
        displayOrder: [2, 5, 1, 4, 3],
        steps: [
          {
            order: 1,
            emoji: "💭",
            text: "디벗을 켜기 전에 내가 아는 것과 궁금한 점을 먼저 생각해요."
          },
          {
            order: 2,
            emoji: "🔍",
            text: "디벗을 켜고 오늘 배울 내용과 관련된 자료를 찾아요."
          },
          {
            order: 3,
            emoji: "📖",
            text: "찾은 이야기가 사실과 맞는지 교과서나 선생님께 다시 확인해요."
          },
          {
            order: 4,
            emoji: "✏️",
            text: "확인한 내용을 내가 이해한 말로 공책에 정리해요."
          },
          {
            order: 5,
            emoji: "🔒",
            text: "조사가 끝난 뒤에는 놀이 앱을 켜지 않고 디벗 화면을 닫아요."
          }
        ],
        hint: "먼저 내 생각을 떠올리고, 찾은 뒤엔 꼭 맞는지 확인한 다음 마무리해야 주인이 될 수 있어요!",
        learned: "디벗을 쓰기 전 스스로 생각하고, 찾은 정보는 책·선생님께 다시 확인하며, 끝난 뒤 오락 사용까지 스스로 조절하는 주인이 되었어요."
      },
      promises: [
        "디벗을 사용하기 전에 스스로 먼저 생각하는 시간을 갖겠습니다. (활용 전·40쪽)",
        "찾은 정보가 맞는지 책이나 선생님께 다시 확인하겠습니다. (활용 중·40쪽)",
        "디벗을 쓸 때 학습 목적과 오락 목적의 사용을 스스로 구분하고 자제하겠습니다. (활용 후·41쪽)"
      ]
    },
    {
      id: "purpose",
      order: 2,
      name: "합목적성",
      chosungName: "ㅎㅁㅈ성",
      color: "#FFCA3A",
      textOnColor: "#111111",
      lightBg: "#FFF4CC",
      monsterName: "합목적성 몬스터",
      monsterType: "purpose",
      mapPos: { x: 33.5, y: 52.0 },
      monster: {
        image: "",
        isAiGenerated: false
      },
      badge: {
        label: "합목적성",
        image: "assets/badge_purpose.png",
        maskImage: "assets/badge_purpose_mask.png",
        isAiGenerated: true
      },
      comic: [
        { image: "assets/comic_purpose_1.jpg", audio: "assets/voice_purpose_1.wav", speaker: "모모", line: "오늘 배울 내용을 디벗으로 찾아야지!", isAiGenerated: true },
        { image: "assets/comic_purpose_2.jpg", audio: "assets/voice_purpose_2.wav", speaker: "모모", line: "선생님 안 보시네… 몰래 우리 반 보드에 있는 게임 할까?", isAiGenerated: true },
        { image: "assets/comic_purpose_3.jpg", audio: "assets/voice_purpose_3.wav", speaker: "모모", line: "아차, 지금은 공부할 시간이야! 닫자.", isAiGenerated: true },
        { image: "assets/comic_purpose_4.jpg", audio: "assets/voice_purpose_4.wav", speaker: "모모", line: "공부 목표에 맞게 쓰니 금방 끝났어!", isAiGenerated: true }
      ],
      description: "재미가 아니라 내 배움과 성장에 도움이 될 때만 씁니다.",
      mission: {
        prompt: "선생님께서 디벗으로 학습 자료를 찾으라고 하셨어요. 알맞은 행동은?",
        image: "",
        audio: "",
        isAiGenerated: false,
        choices: [
          {
            text: "선생님께 안내받은 허용 범위 안에서, 학습 목표에 맞게만 사용한다.",
            isCorrect: true,
            feedback: "정답이에요! 배움과 성장에 도움이 될 때만 바르게 쓰고 있어요."
          },
          {
            text: "선생님 몰래 게임, 유튜브, SNS를 잠깐씩 보다가 다시 돌아온다.",
            isCorrect: false,
            feedback: "안 돼요! 수업과 무관한 콘텐츠는 보지 않기로 약속했어요."
          },
          {
            text: "학습이 끝난 뒤에도 심심하니 목적 없이 계속 사용한다.",
            isCorrect: false,
            feedback: "다시 골라 볼까요? 학습 목적 없이 무분별하게 쓰지 않아요."
          }
        ]
      },
      promises: [
        "선생님께 안내받은 허용 범위 안에서, 디벗을 수업 목적으로만 사용하겠습니다. (활용 전·40쪽)",
        "단순한 호기심이나 재미가 아니라 학습 목표에 맞게 쓰고, 수업과 무관한 콘텐츠(게임, 유튜브, SNS 등)는 보지 않겠습니다. (활용 중·40쪽)",
        "학습이 끝난 뒤에도 학습 목적 없이 무분별하게 사용하지 않겠습니다. (활용 후·41쪽)"
      ]
    },
    {
      id: "inclusion",
      order: 3,
      name: "포용성",
      chosungName: "ㅍㅇ성",
      color: "#2EC46D",
      textOnColor: "#111111",
      lightBg: "#DCF9E6",
      monsterName: "포용성 몬스터",
      monsterType: "inclusion",
      mapPos: { x: 50.0, y: 67.5 },
      monster: {
        image: "",
        isAiGenerated: false
      },
      badge: {
        label: "포용성",
        image: "assets/badge_inclusion.png",
        maskImage: "assets/badge_inclusion_mask.png",
        isAiGenerated: true
      },
      comic: [
        { image: "assets/comic_inclusion_1.jpg", audio: "assets/voice_inclusion_1.wav", speaker: "모모", line: "내 디벗 과제는 벌써 다 끝났어!", isAiGenerated: true },
        { image: "assets/comic_inclusion_2.jpg", audio: "assets/voice_inclusion_2.wav", speaker: "모모", line: "보보가 막혔네… 그냥 나 먼저 쉴까?", isAiGenerated: true },
        { image: "assets/comic_inclusion_3.jpg", audio: "assets/voice_inclusion_3.wav", speaker: "모모", line: "안 돼, 같이 배워야지! 내가 도와줄게.", isAiGenerated: true },
        { image: "assets/comic_inclusion_4.jpg", audio: "assets/voice_inclusion_4.wav", speaker: "보보", line: "고마워 모모야! 같이 하니 쉽고 재밌어!", isAiGenerated: true }
      ],
      description: "누구도 빠지지 않고 모든 친구가 함께 배우도록 씁니다.",
      mission: {
        prompt: "옆 친구가 디벗 사용법을 몰라 어려워하고 있어요. 어떻게 할까요?",
        image: "",
        audio: "",
        isAiGenerated: false,
        choices: [
          {
            text: "내 것만 빨리 끝내고 친구는 모르는 채로 둔다.",
            isCorrect: false,
            feedback: "다시 생각해 볼까요? 모든 친구가 함께 배우는 게 중요해요."
          },
          {
            text: "귀찮으니까 내가 다 해 줄 테니 친구는 보기만 하라고 한다.",
            isCorrect: false,
            feedback: "아쉬워요! 친구도 직접 배우며 성장할 수 있도록 함께 도와줘야 해요."
          },
          {
            text: "함께 사용하며 친절히 도와주고 같이 성장하도록 노력한다.",
            isCorrect: true,
            feedback: "정답이에요! 누구도 빠지지 않게 친구를 돕는 따뜻한 마음이에요."
          }
        ]
      },
      promises: [
        "선생님이나 친구와 함께 사용하며 협력하고 상호작용하는 자세를 준비하겠습니다. (활용 전·40쪽)",
        "디벗을 사용하기 어려운 친구가 있을 때 함께 도와주겠습니다. (활용 중·40쪽)",
        "나 혼자만의 성취가 아니라 친구들과 함께 성장하도록 노력하겠습니다. (활용 후·41쪽)"
      ]
    },
    {
      id: "safety",
      order: 4,
      name: "안전성",
      chosungName: "ㅇㅈ성",
      color: "#2B84FF",
      textOnColor: "#FFFFFF",
      lightBg: "#DDEAFF",
      monsterName: "안전성 몬스터",
      monsterType: "safety",
      mapPos: { x: 66.5, y: 52.0 },
      monster: {
        image: "",
        isAiGenerated: false
      },
      badge: {
        label: "안전성",
        image: "assets/badge_safety.png",
        maskImage: "assets/badge_safety_mask.png",
        isAiGenerated: true
      },
      comic: [
        { image: "assets/comic_safety_1.jpg", audio: "assets/voice_safety_1.wav", speaker: "모모", line: "디벗으로 수업 자료를 잘 보고 있어.", isAiGenerated: true },
        { image: "assets/comic_safety_2.jpg", audio: "assets/voice_safety_2.wav", speaker: "모모", line: "어? 이름이랑 주소를 적으라고 나오네?", isAiGenerated: true },
        { image: "assets/comic_safety_3.jpg", audio: "assets/voice_safety_3.wav", speaker: "선생님", line: "잠깐! 개인정보는 절대 적지 말고 닫자.", isAiGenerated: true },
        { image: "assets/comic_safety_4.jpg", audio: "assets/voice_safety_4.wav", speaker: "모모", line: "입력 안 하고 선생님께 알렸어요!", isAiGenerated: true }
      ],
      description: "내 몸과 마음, 소중한 개인정보를 안전하게 지킵니다.",
      mission: {
        prompt: "디벗을 쓰다가 개인정보를 입력하라는 화면이나 이상한 글이 나왔어요. 어떻게 할까요?",
        image: "",
        audio: "",
        isAiGenerated: false,
        choices: [
          {
            text: "이름·주소·전화번호를 입력하고 다음 화면으로 넘어간다.",
            isCorrect: false,
            feedback: "위험해요! 개인정보와 계정 정보는 절대 입력하거나 알리지 않아요."
          },
          {
            text: "개인정보는 입력하지 않고 선생님이나 부모님께 바로 이야기한다.",
            isCorrect: true,
            feedback: "정답이에요! 내 개인정보와 마음을 안전하게 지키는 올바른 행동이에요."
          },
          {
            text: "궁금하니까 수업 중에도 계속 눌러 보고 친구들에게만 몰래 보여 준다.",
            isCorrect: false,
            feedback: "다시 생각해 볼까요? 불편하거나 이상한 콘텐츠는 바로 어른께 알려야 해요."
          }
        ]
      },
      promises: [
        "이름·주소·전화번호 같은 개인정보와 계정 정보를 다른 사람에게 알리거나 입력하지 않겠습니다. (활용 전·40쪽)",
        "수업 중 디벗으로 수업과 무관한 콘텐츠(게임, 유튜브, SNS 등)를 탐색하지 않겠습니다. (활용 중·40쪽)",
        "불편하거나 이상한 콘텐츠를 접했을 때 선생님이나 부모님께 바로 이야기하겠습니다. (활용 후·41쪽)"
      ]
    },
    {
      id: "transparency",
      order: 5,
      name: "투명성",
      chosungName: "ㅌㅁ성",
      color: "#8E54E9",
      textOnColor: "#FFFFFF",
      lightBg: "#EFE3FF",
      monsterName: "투명성 몬스터",
      monsterType: "transparency",
      mapPos: { x: 84.5, y: 63.5 },
      monster: {
        image: "",
        isAiGenerated: false
      },
      badge: {
        label: "투명성",
        image: "assets/badge_transparency.png",
        maskImage: "assets/badge_transparency_mask.png",
        isAiGenerated: true
      },
      comic: [
        { image: "assets/comic_transparency_1.jpg", audio: "assets/voice_transparency_1.wav", speaker: "모모", line: "디벗으로 찾아서 발표 자료를 만들었어.", isAiGenerated: true },
        { image: "assets/comic_transparency_2.jpg", audio: "assets/voice_transparency_2.wav", speaker: "모모", line: "내가 다 만든 것처럼 출처는 빼 버릴까?", isAiGenerated: true },
        { image: "assets/comic_transparency_3.jpg", audio: "assets/voice_transparency_3.wav", speaker: "선생님", line: "도움받은 곳과 출처를 솔직히 적어 보자.", isAiGenerated: true },
        { image: "assets/comic_transparency_4.jpg", audio: "assets/voice_transparency_4.wav", speaker: "모모", line: "정직하게 출처를 밝히니 마음이 뿌듯해요!", isAiGenerated: true }
      ],
      description: "어디에 도움을 받았는지 솔직히 밝혀 믿음을 쌓습니다.",
      mission: {
        prompt: "디벗으로 자료를 찾아 발표 자료를 만들었어요. 꼭 지켜야 할 것은?",
        image: "",
        audio: "",
        isAiGenerated: false,
        choices: [
          {
            text: "내가 다 직접 만든 것처럼 도움받은 부분과 출처를 숨긴다.",
            isCorrect: false,
            feedback: "아쉬워요! 어디에 도움을 받았는지 솔직하게 밝혀야 믿음을 쌓을 수 있어요."
          },
          {
            text: "스스로 생각한 부분과 도움받은 부분을 구분하고 자료의 출처를 밝힌다.",
            isCorrect: true,
            feedback: "정답이에요! 정직하게 출처를 밝히는 멋진 투명성이에요."
          },
          {
            text: "선생님께 안내받지 않은 범위까지 마음대로 써도 말하지 않는다.",
            isCorrect: false,
            feedback: "다시 골라 볼까요? 디벗 사용 범위는 선생님께 미리 안내받아야 해요."
          }
        ]
      },
      promises: [
        "디벗을 어디까지 사용해도 되는지 선생님께 미리 안내받겠습니다. (활용 전·40쪽)",
        "결과물에서 도움을 받은 부분을 정직하게 표시하고 가져온 자료의 출처를 밝히겠습니다. (활용 중·40쪽)",
        "내가 스스로 생각한 부분과 도움을 받은 부분을 구분하여 밝히겠습니다. (활용 후·41쪽)"
      ]
    }
  ]
};
