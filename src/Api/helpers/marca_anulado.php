<?php
// src/Api/helpers/marca_anulado.php
// ─────────────────────────────────────────────────────────────────────────────
// Marca de agua diagonal "ANULADO" para los PDF de documentos anulados.
//
// Se implementa como TRAIT porque necesita acceder a propiedades/métodos
// protegidos de FPDF ($this->_out, $this->k, $this->h) para aplicar la rotación
// del texto. El truco de rotación es el script estándar de FPDF (rotación con
// matriz de transformación + restauración en _endpage()).
//
// USO dentro de una clase que extiende FPDF:
//     class PDF_X extends FPDF { use MarcaAnuladoPDF; ... }
//     // En cada página (Header() es lo ideal: queda DEBAJO del contenido):
//     $this->marcaAguaAnulado();
//     // Antes de generar:
//     $pdf->setDocumentoAnulado($anulado);   // 1 = anulado
//
// Multi-cliente: si este archivo no está desplegado en el servidor, cada
// endpoint define un trait inerte con el mismo nombre (ver marcar más abajo en
// cada PHP), de modo que el documento se genera como antes (sin marca).
// ─────────────────────────────────────────────────────────────────────────────

if (!trait_exists('MarcaAnuladoPDF')) {

    trait MarcaAnuladoPDF
    {
        /** Ángulo activo de rotación (script estándar de FPDF) */
        protected $angle = 0;

        /** Indica si el documento que se está imprimiendo está anulado */
        protected $documentoAnulado = false;

        /** Texto de la marca de agua */
        protected $textoMarcaAnulado = 'ANULADO';

        /**
         * Marca si el documento está anulado.
         * @param mixed $valor 1 / true = anulado
         * @return $this
         */
        public function setDocumentoAnulado($valor)
        {
            $this->documentoAnulado = ((int) $valor === 1);
            return $this;
        }

        /**
         * @return bool true si el documento está anulado
         */
        public function esDocumentoAnulado()
        {
            return $this->documentoAnulado;
        }

        /**
         * Rota el sistema de coordenadas alrededor de ($x, $y).
         * Script estándar de rotación de FPDF.
         */
        public function Rotate($angle, $x = -1, $y = -1)
        {
            if ($x == -1) $x = $this->x;
            if ($y == -1) $y = $this->y;

            if ($this->angle != 0) {
                $this->_out('Q');
            }
            $this->angle = $angle;

            if ($angle != 0) {
                $angle *= M_PI / 180;
                $c = cos($angle);
                $s = sin($angle);
                $cx = $x * $this->k;
                $cy = ($this->h - $y) * $this->k;
                $this->_out(sprintf(
                    'q %.5F %.5F %.5F %.5F %.2F %.2F cm 1 0 0 1 %.2F %.2F cm',
                    $c,
                    $s,
                    -$s,
                    $c,
                    $cx,
                    $cy,
                    -$cx,
                    -$cy
                ));
            }
        }

        /**
         * Cierra la transformación de rotación al terminar la página.
         */
        public function _endpage()
        {
            if ($this->angle != 0) {
                $this->angle = 0;
                $this->_out('Q');
            }
            parent::_endpage();
        }

        /**
         * Dibuja la marca de agua diagonal "ANULADO" centrada en la página actual.
         * Debe llamarse al INICIO de la página (Header()) para quedar por debajo
         * del contenido del documento.
         *
         * @param string|null $texto        Texto de la marca (por defecto "ANULADO")
         * @param float|null  $tamanoFuente Tamaño de fuente en pt (por defecto automático)
         */
        public function marcaAguaAnulado($texto = null, $tamanoFuente = null)
        {
            if (!$this->documentoAnulado) {
                return;
            }

            $texto = ($texto !== null && $texto !== '') ? $texto : $this->textoMarcaAnulado;

            $anchoPagina = $this->GetPageWidth();
            $altoPagina  = $this->GetPageHeight();

            // Tamaño automático: el texto ocupa ~85% del ancho de la página antes
            // de rotar. Se mide con una fuente de referencia y se escala.
            if ($tamanoFuente === null) {
                $referencia = 10;
                $this->SetFont('Helvetica', 'B', $referencia);
                $anchoReferencia = $this->GetStringWidth($texto);
                if ($anchoReferencia <= 0) {
                    $anchoReferencia = 1;
                }
                $tamanoFuente = $referencia * (($anchoPagina * 0.85) / $anchoReferencia);
                $tamanoFuente = max(12, min(140, $tamanoFuente));
            }

            $this->SetFont('Helvetica', 'B', $tamanoFuente);
            $this->SetTextColor(255, 150, 150); // rojo claro: visible sin tapar la lectura

            $anchoTexto = $this->GetStringWidth($texto);
            $rad = M_PI / 4; // 45°
            $centroX = $anchoPagina / 2;
            $centroY = $altoPagina / 2;

            // Punto de inicio del texto para que su centro caiga en el centro de
            // la página: el texto se dibuja desde ahí avanzando en la dirección
            // rotada (cos45, -sin45), así que se retrocede media longitud.
            $inicioX = $centroX - ($anchoTexto / 2) * cos($rad);
            $inicioY = $centroY + ($anchoTexto / 2) * sin($rad);

            $this->Rotate(45, $inicioX, $inicioY);
            $this->Text($inicioX, $inicioY, $texto);
            $this->Rotate(0);

            // Restaurar el color de texto para el contenido que sigue
            $this->SetTextColor(0, 0, 0);
        }
    }
}
