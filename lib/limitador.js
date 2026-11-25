/**
 * lib/limitador.js — cuántas veces se puede intentar algo.
 *
 * Sin límite, cualquiera podía probar miles de contraseñas contra una
 * cuenta hasta acertar, o crear cuentas falsas por montones. Esto pone un
 * tope por ventana de tiempo y dice cuánto falta para poder volver a
 * intentar.
 *
 * Vive en memoria, sin dependencias. Alcanza mientras el servidor sea uno
 * solo (el plan gratuito de Render lo es); con varios, cada uno llevaría
 * su propia cuenta y habría que pasarlo a la base.
 *
 * El reloj se recibe de afuera para poder probarlo sin esperar quince
 * minutos de verdad.
 */
class Limitador {
    /**
     * @param {object} o
     *   maximo     intentos permitidos dentro de la ventana
     *   ventanaMs  largo de la ventana en milisegundos
     *   ahora      reloj, por defecto Date.now
     */
    constructor({ maximo, ventanaMs, ahora = Date.now }) {
        this.maximo = maximo;
        this.ventanaMs = ventanaMs;
        this.ahora = ahora;
        this.marcas = new Map();     // clave → [instantes de cada intento]
    }

    vigentes(clave) {
        const desde = this.ahora() - this.ventanaMs;
        const lista = (this.marcas.get(clave) || []).filter(t => t > desde);
        if (lista.length) this.marcas.set(clave, lista);
        else this.marcas.delete(clave);
        return lista;
    }

    /** ¿Se puede intentar? No cuenta el intento: eso lo hace `anotar`. */
    consultar(clave) {
        const lista = this.vigentes(clave);
        if (lista.length < this.maximo) return { permitido: true, quedan: this.maximo - lista.length };
        // Se libera un lugar cuando vence el intento más viejo de la ventana.
        const esperaMs = lista[0] + this.ventanaMs - this.ahora();
        return { permitido: false, quedan: 0, esperaMs: Math.max(1000, esperaMs) };
    }

    anotar(clave) {
        const lista = this.vigentes(clave);
        lista.push(this.ahora());
        this.marcas.set(clave, lista);
    }

    olvidar(clave) { this.marcas.delete(clave); }

    /** Borra lo vencido, para que el mapa no crezca sin fin. */
    limpiar() { for (const clave of [...this.marcas.keys()]) this.vigentes(clave); }
}

/** "en unos segundos", "en un minuto", "en 3 minutos", "en una hora". */
function esperaLegible(ms) {
    if (ms < 60000) return "en unos segundos";
    const min = Math.ceil(ms / 60000);
    if (min < 60) return min === 1 ? "en un minuto" : `en ${min} minutos`;
    const horas = Math.round(min / 60);
    return horas === 1 ? "en una hora" : `en ${horas} horas`;
}

module.exports = { Limitador, esperaLegible };
