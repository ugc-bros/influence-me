import type { GeneratedBrief } from "./domain";
import type { CampaignId } from "./brand-demo";

// The briefs behind the three sample campaigns, in both languages. They use
// the same shape as a brief generated with Amazon Bedrock.

type Pair = { en: GeneratedBrief; es: GeneratedBrief };

const common = {
  brandName: "Orbit Notes",
  source: "demo-simulator" as const,
};

export const SAMPLE_BRIEFS: Record<CampaignId, Pair> = {
  "cmp-orbit-ugc": {
    en: {
      ...common,
      category: "Productivity app",
      targetAudience: "University students and young professionals who keep notes in five places.",
      valueProp: "Orbit Notes turns messy notes into a clear task list in seconds.",
      campaignTitle: "App Walkthrough",
      format: "classic_ugc",
      recommendedTier: "silver",
      targetDurationSec: 20,
      requiredMentions: ["Orbit Notes", "Free to try"],
      requiredDisclosure: "#Ad on screen in the first second",
      cta: "Try Orbit Notes free, link in bio",
      hooks: [
        { angle: "Problem first", script: "My notes were everywhere, so I never knew what to do next." },
        { angle: "Before and after", script: "This is a page full of chaos. Watch it become three tasks." },
        { angle: "Side-by-side", script: "Paper planner versus Orbit Notes: same week, different results." },
        { angle: "30-second demo", script: "Give me 30 seconds and I'll plan your whole week." },
      ],
      shotList: [
        "Close-up of a messy notebook page",
        "Screen recording: paste notes into Orbit Notes",
        "The task list appears, tap to check one off",
        "Face to camera with the call to action",
      ],
      dosAndDonts: {
        dos: ["Show the app on screen for at least 5 seconds", "Film vertical 9:16 in natural light", "Say the brand name out loud"],
        donts: ["Mention other note apps by name", "Use copyrighted music", "Promise grades or results"],
      },
    },
    es: {
      ...common,
      category: "App de productividad",
      targetAudience: "Universitarios y profesionistas jóvenes que tienen notas en cinco lugares.",
      valueProp: "Orbit Notes convierte notas desordenadas en una lista de tareas en segundos.",
      campaignTitle: "Demo de la app",
      format: "classic_ugc",
      recommendedTier: "silver",
      targetDurationSec: 20,
      requiredMentions: ["Orbit Notes", "Prueba gratis"],
      requiredDisclosure: "#Ad en pantalla desde el primer segundo",
      cta: "Prueba Orbit Notes gratis, link en bio",
      hooks: [
        { angle: "Primero el problema", script: "Tenía notas por todos lados y nunca sabía qué seguía." },
        { angle: "Antes y después", script: "Esta es una página llena de caos. Mira cómo se vuelve tres tareas." },
        { angle: "Comparación", script: "Agenda de papel contra Orbit Notes: misma semana, otro resultado." },
        { angle: "Demo en 30 segundos", script: "Dame 30 segundos y te organizo la semana." },
      ],
      shotList: [
        "Primer plano de una libreta desordenada",
        "Grabación de pantalla: pegar las notas en Orbit Notes",
        "Aparece la lista de tareas; tocar una para completarla",
        "A cámara, con la llamada a la acción",
      ],
      dosAndDonts: {
        dos: ["Mostrar la app en pantalla al menos 5 segundos", "Grabar vertical 9:16 con luz natural", "Decir el nombre de la marca en voz alta"],
        donts: ["Mencionar otras apps de notas", "Usar música con derechos", "Prometer calificaciones o resultados"],
      },
    },
  },
  "cmp-orbit-canvas": {
    en: {
      ...common,
      category: "Productivity app",
      targetAudience: "Students who follow study-with-me and planning creators.",
      valueProp: "A daily study routine is easier when your plan lives in one place.",
      campaignTitle: "Daily Study Canvas",
      format: "canvas",
      recommendedTier: "gold",
      targetDurationSec: 30,
      requiredMentions: ["Orbit Notes"],
      requiredDisclosure: "#Ad in the caption and on screen",
      cta: "Plan your study week with Orbit Notes",
      hooks: [
        { angle: "Routine", script: "Day 47 of studying with me. Here's today's plan." },
        { angle: "Reset", script: "Sunday reset: everything I need to do this week, in one list." },
        { angle: "Exam week", script: "Three exams, one plan. This is how I'm doing it." },
      ],
      shotList: [
        "Desk setup at the start of the session",
        "Orbit Notes plan for the day on screen",
        "Timelapse of the study block",
        "Checking off the day's tasks",
      ],
      dosAndDonts: {
        dos: ["Post once a day on the agreed network", "Keep Orbit Notes visible during the plan", "Reply to comments that ask about the app"],
        donts: ["Repost the same video on two days", "Hide the #Ad in the hashtags", "Show other study apps"],
      },
    },
    es: {
      ...common,
      category: "App de productividad",
      targetAudience: "Estudiantes que siguen a creadores de “estudia conmigo” y planeación.",
      valueProp: "Una rutina diaria de estudio es más fácil cuando tu plan vive en un solo lugar.",
      campaignTitle: "Canvas de estudio diario",
      format: "canvas",
      recommendedTier: "gold",
      targetDurationSec: 30,
      requiredMentions: ["Orbit Notes"],
      requiredDisclosure: "#Ad en la descripción y en pantalla",
      cta: "Planea tu semana de estudio con Orbit Notes",
      hooks: [
        { angle: "Rutina", script: "Día 47 estudiando conmigo. Este es el plan de hoy." },
        { angle: "Reinicio", script: "Reinicio del domingo: todo lo de esta semana en una lista." },
        { angle: "Exámenes", script: "Tres exámenes, un plan. Así lo estoy haciendo." },
      ],
      shotList: [
        "El escritorio al empezar la sesión",
        "El plan del día en Orbit Notes, en pantalla",
        "Timelapse del bloque de estudio",
        "Marcar las tareas del día como hechas",
      ],
      dosAndDonts: {
        dos: ["Publicar una vez al día en la red acordada", "Mantener Orbit Notes visible durante el plan", "Responder comentarios que pregunten por la app"],
        donts: ["Repetir el mismo video dos días", "Esconder el #Ad entre los hashtags", "Mostrar otras apps de estudio"],
      },
    },
  },
  "cmp-spring-hooks": {
    en: {
      ...common,
      category: "Productivity app",
      targetAudience: "First-year students starting a new semester.",
      valueProp: "Start the semester organized: classes, deadlines and tasks in one plan.",
      campaignTitle: "Back-to-Campus Hooks",
      format: "classic_ugc",
      recommendedTier: "bronze",
      targetDurationSec: 15,
      requiredMentions: ["Orbit Notes", "Free to try"],
      requiredDisclosure: "#Ad on screen in the first second",
      cta: "Try Orbit Notes free, link in bio",
      hooks: [
        { angle: "First week", script: "First week of classes and I already have 12 deadlines." },
        { angle: "Exam week", script: "How I survived exam week without an all-nighter." },
        { angle: "Group project", script: "The group project board that saved my grade." },
        { angle: "Library hack", script: "My library hack: one list, zero sticky notes." },
      ],
      shotList: [
        "Walking into campus or class",
        "Syllabus or schedule on the desk",
        "Orbit Notes turning it into a plan",
        "Call to action to camera",
      ],
      dosAndDonts: {
        dos: ["Film on a real campus or study space", "Keep it under 15 seconds", "Show the plan on screen"],
        donts: ["Show other students without their consent", "Mention a university by name", "Use copyrighted music"],
      },
    },
    es: {
      ...common,
      category: "App de productividad",
      targetAudience: "Estudiantes de primer año que empiezan el semestre.",
      valueProp: "Empieza el semestre en orden: clases, entregas y tareas en un solo plan.",
      campaignTitle: "Hooks de regreso a clases",
      format: "classic_ugc",
      recommendedTier: "bronze",
      targetDurationSec: 15,
      requiredMentions: ["Orbit Notes", "Prueba gratis"],
      requiredDisclosure: "#Ad en pantalla desde el primer segundo",
      cta: "Prueba Orbit Notes gratis, link en bio",
      hooks: [
        { angle: "Primera semana", script: "Primera semana de clases y ya tengo 12 entregas." },
        { angle: "Exámenes", script: "Cómo sobreviví a exámenes sin desvelarme." },
        { angle: "Proyecto en equipo", script: "El tablero del proyecto en equipo que salvó mi calificación." },
        { angle: "Biblioteca", script: "Mi truco de biblioteca: una lista, cero post-its." },
      ],
      shotList: [
        "Llegando al campus o al salón",
        "El temario o el horario en el escritorio",
        "Orbit Notes convirtiéndolo en un plan",
        "Llamada a la acción a cámara",
      ],
      dosAndDonts: {
        dos: ["Grabar en un campus o lugar de estudio real", "Durar menos de 15 segundos", "Mostrar el plan en pantalla"],
        donts: ["Mostrar a otros estudiantes sin permiso", "Nombrar una universidad", "Usar música con derechos"],
      },
    },
  },
};
