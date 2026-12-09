import type { Booster, GoalKey } from '../engine/types.ts'
export type Translate = (ru:string,en:string)=>string
export const art = (name:string)=>import.meta.env.BASE_URL+'art/'+name+'.webp'
export const names:Record<GoalKey,[string,string]> = {
  ruby:['Рубин','Ruby'],ice:['Синий кристалл','Blue crystal'],emerald:['Изумруд','Emerald'],gold:['Золотая звезда','Gold star'],
  violet:['Сфера','Orb'],planet:['Мини-планета','Mini planet'],energy:['Энергокристалл','Energy gem'],score:['Очки','Score'],
  frost:['Лёд','Frost'],rock:['Астероиды','Asteroids'],dust:['Пыль','Dust'],cloud:['Облака','Clouds'],heat:['Тепловые клетки','Heat tiles'],
  plasma:['Плазма','Plasma'],ring:['Кольца','Rings'],capsule:['Капсулы','Capsules'],artifact:['Артефакты','Artifacts'],star:['Замёрзшие звёзды','Frozen stars'],
  charge:['Заряд корабля','Ship charge'],portal:['Порталы','Portals'],core:['Солнечные ядра','Solar cores'],
}
export const boosters:Record<Booster,[string,string,string,string]> = {
  bomb:['Звёздная бомба','Star bomb','Бомба на старте уровня','Start with a bomb'],
  rocket:['Ракета','Rocket','Ракета на старте уровня','Start with a rocket'],
  nova:['Сверхновая','Supernova','Сверхновая на старте','Start with a supernova'],
  moves3:['+3 хода','+3 moves','Три дополнительных хода','Three extra moves'],
  moves5:['+5 ходов','+5 moves','Пять дополнительных ходов','Five extra moves'],
  hammer:['Метеоритный молот','Meteor hammer','Убери выбранную фигурку','Clear a chosen cell'],
  laser:['Лазер','Laser','Очисти горизонтальный ряд','Clear a row'],
  shift:['Гравитационный сдвиг','Gravity shift','Обменяй две любые фигурки','Swap any two pieces'],
  shuffle:['Космический вихрь','Cosmic vortex','Перемешай поле','Shuffle the board'],
  impulse:['Энергетический импульс','Energy pulse','Сними слой препятствия','Remove one obstacle layer'],
  time:['Временная аномалия','Time anomaly','Добавь три хода','Add three moves'],
}
export const tutorialText:Record<string,[string,string]> = {
  swap:['Обменяй соседние фигурки, чтобы собрать три одинаковые. Мигающая пара подскажет ход.','Swap neighboring pieces to match at least three. Look for the highlighted pair.'],
  frost:['Собери совпадение прямо на льду, чтобы снять слой.','Make a match directly over the ice to remove a layer.'],
  rocket:['Четыре фигурки в ряд создают ракету. Совпадение с ракетой очищает линию.','Match four in a line to make a rocket. Match it to clear a line.'],
  drone:['Квадрат из четырёх одинаковых фигурок создаёт дрон. Он сам находит полезную цель.','Match a square of four to make a drone. It finds useful targets.'],
  nova:['Пять фигурок на одной линии создают сверхновую. Поменяй её с фигуркой нужного цвета.','Match five in a line to make a supernova. Swap it with the color you want to clear.'],
  bomb:['Совпадение в форме Т или L создаёт бомбу. Она очищает соседние клетки.','T and L matches make a bomb. It clears the surrounding cells.'],
  vortex:['На Нептуне лёд бывает многослойным. Каждые шесть ходов вихрь перемешивает поле.','Neptune has layered ice. A vortex shuffles the board every six moves.'],
  gravity:['В правом столбце Урана фигурки поднимаются. Учитывай обратную гравитацию.','Pieces rise in the right column on Uranus. Plan around reversed gravity.'],
  ring:['Совпадения рядом с астероидом снимают его слои. Кольца разрушаются совпадениями внутри клетки.','Matches next to an asteroid damage it. Match inside ring cells to clear them.'],
  storm:['На Юпитере каждые пять ходов буря ударяет по одному препятствию.','Every five moves, a Jupiter storm strikes an obstacle.'],
  dust:['Пыль блокирует обмен. Совпадение через запылённую клетку снимает слой.','Dust blocks swapping. Match through a dusty tile to remove a layer.'],
  portal:['Совпадения у пары порталов заряжают их и переносят фигурки между участками.','Matches at linked portals activate them and move pieces between zones.'],
  spread:['Облака разрастаются каждые пять ходов. Совпадения внутри облаков очищают клетки.','Clouds spread every five moves. Match inside a cloud to clear it.'],
  heat:['На чётных ходах нагрев помогает снять сразу два тепловых слоя.','On even turns, heat helps clear two layers at once.'],
  plasma:['Используй каскады и фигурки с областью очистки, чтобы убрать солнечную плазму.','Use cascades and area-clearing pieces to remove solar plasma.'],
}
