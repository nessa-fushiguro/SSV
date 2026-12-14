/**
 * Reglas de modularidad de la semana 6.
 * Se conservan las capas de semana 5; se detectan ciclos y atajos peligrosos.
 */
module.exports = {
  forbidden: [
    {
      name: 'sin-dependencias-circulares',
      comment: 'Los ciclos hacen que los módulos deban cambiar y probarse juntos.',
      severity: 'error',
      from: {},
      to: { circular: true },
    },
    {
      name: 'presentacion-no-accede-a-persistencia',
      comment: 'Las rutas y controladores deben pasar por la aplicación.',
      severity: 'error',
      from: { path: '^src/presentation/' },
      to: { path: '^src/persistence/' },
    },
    {
      name: 'dominio-no-depende-de-capas-ni-frameworks',
      comment: 'El modelo del dominio no debe importar Express, PostgreSQL ni otras capas.',
      severity: 'error',
      from: { path: '^src/domain/' },
      to: { path: '^(src/(presentation|application|persistence)/|node_modules/(express|pg)/)' },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
  },
};
