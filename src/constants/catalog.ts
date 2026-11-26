import { bookAdditions } from '@/constants/book-additions';

export type Book = { title: string; author: string; category: string; color: string; cover: string; coverImage?: number; rating?: number; ratingEstimated?: boolean; pages: number; description: string };
const baseBooks: Book[] = [
  { title: 'O pequeno príncipe', author: 'Antoine de Saint-Exupéry', category: 'Ficção', color: '#466D67', cover: 'L', coverImage: require('@/assets/images/capas/Captura de tela 2026-11-24 142534.png'), pages: 96, description: 'Um menino viajante percorre planetas e descobre o valor da amizade, do cuidado e das coisas essenciais.' },
  { title: '1984', author: 'George Orwell', category: 'Ficção', color: '#8B7468', cover: '1984', coverImage: require('@/assets/images/capas/Captura de tela 2026-11-24 142540.png'), pages: 328, description: 'Um clássico sobre vigilância, liberdade e poder em uma sociedade controlada.' },
  { title: 'Dom Casmurro', author: 'Machado de Assis', category: 'Drama', color: '#778577', cover: 'DC', coverImage: require('@/assets/images/capas/Captura de tela 2026-11-24 142524.png'), pages: 256, description: 'Bentinho revisita sua história de amor com Capitu em um dos grandes romances brasileiros.' },
  { title: 'A biblioteca da meia-noite', author: 'Matt Haig', category: 'Fantasia', color: '#60777A', cover: 'L', coverImage: require('@/assets/images/capas/Captura de tela 2026-11-24 142529.png'), pages: 308, description: 'Entre a vida e a morte, Nora encontra uma biblioteca de vidas que poderia ter vivido.' },
  { title: 'Orgulho e preconceito', author: 'Jane Austen', category: 'Romance', color: '#A17D7A', cover: 'O&P', coverImage: require('@/assets/images/capas/Captura de tela 2026-11-24 142513.png'), pages: 424, description: 'Elizabeth Bennet e Mr. Darcy enfrentam expectativas, orgulho e primeiras impressões.' },
  { title: 'O Hobbit', author: 'J.R.R. Tolkien', category: 'Aventura', color: '#6D795D', cover: 'OH', coverImage: require('@/assets/images/capas/Captura de tela 2026-11-24 142518.png'), pages: 310, description: 'Bilbo Bolseiro parte em uma jornada inesperada ao lado de anões e de um mago.' },
  { title: 'Um Estudo em Vermelho', author: 'Arthur Conan Doyle', category: 'Mistério', color: '#7B6860', cover: 'EV', coverImage: require('@/assets/images/capas/Captura de tela 2026-11-24 142501.png'), pages: 188, description: 'Sherlock Holmes e Watson investigam um crime que desafia a Scotland Yard.' },
  { title: 'Quarto de Despejo', author: 'Carolina Maria de Jesus', category: 'Biografia', color: '#91755D', cover: 'QD', coverImage: require('@/assets/images/capas/Captura de tela 2026-11-24 142507.png'), pages: 200, description: 'O diário de Carolina Maria de Jesus registra seu cotidiano e sua luta por dignidade.' },
  { title: 'O Menino Maluquinho', author: 'Ziraldo', category: 'Infantil', color: '#D09B4A', cover: 'OM', coverImage: require('@/assets/images/capas/Captura de tela 2026-11-24 142447.png'), pages: 112, description: 'As aventuras e descobertas de um menino criativo, divertido e cheio de energia.' },
  { title: 'O Código Da Vinci', author: 'Dan Brown', category: 'Suspense', color: '#65727A', cover: 'CV', coverImage: require('@/assets/images/capas/Captura de tela 2026-11-24 142452.png'), pages: 432, description: 'Robert Langdon segue pistas enigmáticas em uma investigação cheia de reviravoltas.' },
  { title: 'Hábitos Atômicos', author: 'James Clear', category: 'Desenvolvimento pessoal', color: '#668276', cover: 'HA', coverImage: require('@/assets/images/capas/Captura de tela 2026-11-24 142436.png'), pages: 320, description: 'Um guia prático sobre como pequenas mudanças podem transformar hábitos ao longo do tempo.' },
  { title: 'Quatro Bons Mentirosos', author: 'Sarah Wishart', category: 'Suspense', color: '#19374A', cover: '4M', coverImage: require('@/assets/images/capas/Captura de tela 2026-11-24 142441.png'), pages: 320, description: 'Quatro jovens guardam segredos que ameaçam mudar tudo o que acreditam saber.' },
  { title: 'Jantar Secreto', author: 'Raphael Montes', category: 'Suspense', color: '#F4F1EC', cover: 'JS', coverImage: require('@/assets/images/capas/Captura de tela 2026-11-24 102613.png'), pages: 368, description: 'Quatro amigos dividem um apartamento no Rio e acabam envolvidos em um negócio perigoso.' },
  { title: 'Memórias Póstumas de Brás Cubas', author: 'Machado de Assis', category: 'Clássicos', color: '#D98942', cover: 'MC', coverImage: require('@/assets/images/capas/Captura de tela 2026-11-24 142429.png'), pages: 256, description: 'Brás Cubas narra sua vida depois da morte, com ironia e observações sobre a sociedade.' },
  { title: 'O Príncipe Cruel', author: 'Holly Black', category: 'Fantasia', color: '#E5D5B4', cover: 'PC', coverImage: require('@/assets/images/capas/Captura de tela 2026-11-24 142409.png'), pages: 336, description: 'Jude tenta sobreviver às intrigas e disputas de poder no reino das fadas.' },
  { title: 'A Revolução dos Bichos', author: 'George Orwell', category: 'Ficção', color: '#A92B25', cover: 'RB', coverImage: require('@/assets/images/capas/Captura de tela 2026-11-24 142418.png'), pages: 152, description: 'Os animais de uma fazenda se rebelam e criam uma nova ordem que logo revela contradições.' },
 ];
const getDisplayRating = (title: string) => {
  const hash = Array.from(title).reduce((value, character) => (value * 31 + character.charCodeAt(0)) >>> 0, 7);
  return 3.8 + (hash % 12) / 10;
};
export const getBookRating = (book: Book) => book.rating ?? getDisplayRating(book.title);
export const isBookRatingEstimated = (book: Book) => book.ratingEstimated ?? true;
const addedBookColors = ['#5E7E9D', '#A26A5A', '#6A8063', '#8A6F9E', '#C17A55', '#597B78', '#997A45', '#687E9E'];
export const books: Book[] = [...baseBooks, ...bookAdditions.map((book, index): Book => ({
  ...book,
  color: addedBookColors[index % addedBookColors.length],
  cover: book.title.split(/\s+/).filter(word => !['o', 'a', 'de', 'da', 'do', 'e', 'the', 'and'].includes(word.toLocaleLowerCase('pt-BR'))).slice(0, 2).map(word => word[0]).join('').toUpperCase(),
  pages: 180 + ((index * 37) % 400),
  description: 'Uma obra de ' + book.category.toLocaleLowerCase('pt-BR') + ' de ' + book.author + '.',
}))];
