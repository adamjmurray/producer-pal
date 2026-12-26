{
  "patcher": {
    "fileversion": 1,
    "appversion": {
      "major": 9,
      "minor": 1,
      "revision": 5,
      "architecture": "x64",
      "modernui": 1
    },
    "classnamespace": "box",
    "rect": [
      100,
      100,
      800,
      400
    ],
    "openrect": [
      0,
      0,
      0,
      169
    ],
    "openinpresentation": 1,
    "default_fontsize": 10,
    "default_fontname": "Arial Bold",
    "gridsize": [
      8,
      8
    ],
    "dependency_cache": [],
    "latency": 0,
    "is_mpe": 0,
    "minimum_live_version": "12.2",
    "minimum_max_version": "9",
    "boxes": [
      {
        "box": {
          "id": "vst",
          "maxclass": "newobj",
          "text": "vst~ 2 2",
          "numinlets": 2,
          "numoutlets": 8,
          "patching_rect": [
            20,
            120,
            260,
            40
          ],
          "varname": "vst",
          "saved_object_attributes": {
            "autosave": 0,
            "parameter_enable": 0,
            "valuemode": 2
          }
        }
      },
      {
        "box": {
          "id": "out",
          "maxclass": "newobj",
          "text": "plugout~",
          "numinlets": 2,
          "numoutlets": 0,
          "patching_rect": [
            20,
            220,
            80,
            22
          ]
        }
      },
      {
        "box": {
          "id": "names",
          "maxclass": "newobj",
          "text": "prepend pname",
          "numinlets": 1,
          "numoutlets": 1,
          "patching_rect": [
            140,
            180,
            90,
            22
          ]
        }
      },
      {
        "box": {
          "id": "values",
          "maxclass": "newobj",
          "text": "prepend pval",
          "numinlets": 1,
          "numoutlets": 1,
          "patching_rect": [
            240,
            180,
            90,
            22
          ]
        }
      },
      {
        "box": {
          "id": "programs",
          "maxclass": "newobj",
          "text": "prepend pgmname",
          "numinlets": 1,
          "numoutlets": 1,
          "patching_rect": [
            340,
            180,
            110,
            22
          ]
        }
      },
      {
        "box": {
          "id": "req",
          "maxclass": "newobj",
          "text": "r ppal-plugin-host-req",
          "numinlets": 0,
          "numoutlets": 1,
          "patching_rect": [
            300,
            20,
            140,
            22
          ]
        }
      },
      {
        "box": {
          "id": "code",
          "maxclass": "v8.codebox",
          "code": "",
          "filename": "none",
          "fontface": 0,
          "fontname": "<Monospaced>",
          "fontsize": 11,
          "numinlets": 1,
          "numoutlets": 1,
          "outlettype": [
            ""
          ],
          "patching_rect": [
            300,
            60,
            400,
            50
          ],
          "saved_object_attributes": {
            "parameter_enable": 0
          }
        }
      },
      {
        "box": {
          "id": "midiin",
          "maxclass": "newobj",
          "text": "midiin",
          "numinlets": 1,
          "numoutlets": 1,
          "patching_rect": [
            20,
            20,
            50,
            22
          ]
        }
      },
      {
        "box": {
          "id": "parse",
          "maxclass": "newobj",
          "text": "midiparse",
          "numinlets": 1,
          "numoutlets": 8,
          "patching_rect": [
            20,
            50,
            100,
            22
          ]
        }
      },
      {
        "box": {
          "id": "vststate",
          "maxclass": "newobj",
          "text": "pattr vststate @parameter_enable 1",
          "varname": "vststate",
          "numinlets": 1,
          "numoutlets": 3,
          "outlettype": [
            "",
            "",
            "bang"
          ],
          "patching_rect": [
            20,
            260,
            230,
            22
          ],
          "saved_object_attributes": {
            "parameter_enable": 1,
            "thru": 2
          },
          "saved_attribute_attributes": {
            "valueof": {
              "parameter_longname": "ppal_state",
              "parameter_shortname": "ppal_state",
              "parameter_type": 3,
              "parameter_invisible": 1
            }
          }
        }
      },
      {
        "box": {
          "id": "vstname",
          "maxclass": "newobj",
          "text": "pattr vstname @parameter_enable 1",
          "varname": "vstname",
          "numinlets": 1,
          "numoutlets": 3,
          "outlettype": [
            "",
            "",
            "bang"
          ],
          "patching_rect": [
            20,
            290,
            230,
            22
          ],
          "saved_object_attributes": {
            "parameter_enable": 1
          },
          "saved_attribute_attributes": {
            "valueof": {
              "parameter_longname": "ppal_name",
              "parameter_shortname": "ppal_name",
              "parameter_type": 3,
              "parameter_invisible": 1
            }
          }
        }
      }
    ],
    "lines": [
      {
        "patchline": {
          "source": [
            "vst",
            0
          ],
          "destination": [
            "out",
            0
          ]
        }
      },
      {
        "patchline": {
          "source": [
            "vst",
            1
          ],
          "destination": [
            "out",
            1
          ]
        }
      },
      {
        "patchline": {
          "source": [
            "vst",
            2
          ],
          "destination": [
            "names",
            0
          ]
        }
      },
      {
        "patchline": {
          "source": [
            "vst",
            3
          ],
          "destination": [
            "values",
            0
          ]
        }
      },
      {
        "patchline": {
          "source": [
            "names",
            0
          ],
          "destination": [
            "code",
            0
          ]
        }
      },
      {
        "patchline": {
          "source": [
            "values",
            0
          ],
          "destination": [
            "code",
            0
          ]
        }
      },
      {
        "patchline": {
          "source": [
            "vst",
            5
          ],
          "destination": [
            "programs",
            0
          ]
        }
      },
      {
        "patchline": {
          "source": [
            "programs",
            0
          ],
          "destination": [
            "code",
            0
          ]
        }
      },
      {
        "patchline": {
          "source": [
            "req",
            0
          ],
          "destination": [
            "code",
            0
          ]
        }
      },
      {
        "patchline": {
          "source": [
            "code",
            0
          ],
          "destination": [
            "vst",
            0
          ]
        }
      },
      {
        "patchline": {
          "source": [
            "midiin",
            0
          ],
          "destination": [
            "parse",
            0
          ]
        }
      },
      {
        "patchline": {
          "source": [
            "parse",
            7
          ],
          "destination": [
            "vst",
            0
          ]
        }
      }
    ],
    "project": {
      "version": 1,
      "creationdate": 3590052786,
      "modificationdate": 3590052786,
      "viewrect": [
        0,
        0,
        300,
        500
      ],
      "autoorganize": 1,
      "hideprojectwindow": 1,
      "showdependencies": 1,
      "autolocalize": 0,
      "contents": {
        "patchers": {}
      },
      "layout": {},
      "searchpath": {},
      "detailsvisible": 0,
      "amxdtype": 1768515945,
      "readonly": 0,
      "devpathtype": 0,
      "devpath": ".",
      "sortmode": 0,
      "viewmode": 0,
      "includepackages": 0
    },
    "autosave": 0,
    "parameters": {
      "parameterbanks": {},
      "inherited_shortname": 1
    }
  }
}
